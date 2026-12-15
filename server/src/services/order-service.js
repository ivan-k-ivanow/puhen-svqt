import orderRepository from '../repositories/order-repository.js';
import productRepository from '../repositories/product-repository.js';
import orderPhotoService from './order-photo-service.js';
import econtService, { EcontError } from './econt-service.js';
import { randomUUID } from 'node:crypto';

const STATUS_LABELS = {
    NEW: 'Нова',
    CONFIRMED: 'Потвърдена',
    IN_PROGRESS: 'В изработка',
    READY: 'Готова',
    LABEL_CREATED: 'Товарителница',
    SHIPPED: 'Изпратена',
    DELIVERED: 'Доставена',
    CANCELLED: 'Отказана',
};

function calculateTotal(items) {
    const total = items.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0
    );

    return Math.round(total * 100) / 100;
}

function toDate(value) {
    return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

// Пазим само пътя и името на снимките – временните линкове не се записват.
function cleanPersonalization(personalization) {
    if (!Array.isArray(personalization) || personalization.length === 0) {
        return undefined;
    }

    return personalization.map(entry => ({
        fieldId: entry.fieldId ?? null,
        label: entry.label,
        type: entry.type,
        value: entry.type === 'PHOTO' && Array.isArray(entry.value)
            ? entry.value.map(photo => ({ path: photo.path ?? null, name: photo.name ?? null }))
            : entry.value,
    }));
}

function prepareItems(items) {
    return items.map(item => ({
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        productId: item.productId || null,
        personalization: cleanPersonalization(item.personalization),
    }));
}

function photoPaths(order) {
    return (order.items ?? []).flatMap(item =>
        (Array.isArray(item.personalization) ? item.personalization : [])
            .filter(entry => entry.type === 'PHOTO' && Array.isArray(entry.value))
            .flatMap(entry => entry.value.map(photo => photo.path).filter(Boolean))
    );
}

// Добавя временни линкове към снимките, за да се виждат в админа.
async function withPhotoLinks(order) {
    if (!order) {
        return order;
    }

    const items = await Promise.all(
        order.items.map(async item => {
            if (!Array.isArray(item.personalization)) {
                return item;
            }

            const personalization = await Promise.all(
                item.personalization.map(async entry => {
                    if (entry.type !== 'PHOTO' || !Array.isArray(entry.value)) {
                        return entry;
                    }

                    const value = await Promise.all(
                        entry.value.map(async photo => {
                            if (!photo.path) {
                                return photo;
                            }

                            try {
                                return { ...photo, ...(await orderPhotoService.createPhotoLinks(photo)) };
                            } catch (error) {
                                console.error('Error creating photo link:', error);
                                return photo;
                            }
                        })
                    );

                    return { ...entry, value };
                })
            );

            return { ...item, personalization };
        })
    );

    return { ...order, items };
}

function statusEntry(status, trackingNumber) {
    let message = `Статус: ${STATUS_LABELS[status]}`;

    if ((status === 'SHIPPED' || status === 'LABEL_CREATED') && trackingNumber) {
        message += ` · № ${trackingNumber}`;
    }

    return { message, status };
}

async function countNewOrders() {
    return orderRepository.countNewOrders();
}

async function getAllOrders() {
    return await orderRepository.getAllOrders();
}

async function getProductionOrders() {
    return await orderRepository.getProductionOrders();
}

async function getOrderById(id) {
    return await withPhotoLinks(await orderRepository.getOrderById(id));
}

async function createOrder(data) {
    const items = prepareItems(data.items);

    return await orderRepository.createOrder(
        {
            ...data,
            deadline: toDate(data.deadline),
            items,
            total: calculateTotal(items),
        },
        'Поръчката е създадена'
    );
}

// „Товарителница“ е само за поръчка с товарителница в Еконт – създава се от прозореца в поръчката.
function checkStatusChange(current, status) {
    if (status === current.status) {
        return;
    }

    if (status === 'LABEL_CREATED' && !current.econtShipment) {
        throw new OrderValidationError('Създайте товарителница от поръчката – статусът се сменя сам.');
    }

    const earlier = ['NEW', 'CONFIRMED', 'READY'];

    if (current.econtShipment && earlier.includes(status)) {
        throw new OrderValidationError('Първо анулирайте товарителницата в Еконт.');
    }
}

async function updateOrder(id, data) {
    const current = await orderRepository.getOrderById(id);

    if (!current) {
        return null;
    }

    checkStatusChange(current, data.status);

    const items = prepareItems(data.items);
    const history = [{ message: 'Поръчката е редактирана' }];

    if (data.status !== current.status) {
        history.push(statusEntry(data.status, data.trackingNumber));
    }

    if (data.isPaid !== current.isPaid) {
        history.push({
            message: data.isPaid ? 'Плащането е получено' : 'Плащането е отменено',
        });
    }

    return await withPhotoLinks(await orderRepository.updateOrder(
        id,
        {
            ...data,
            deadline: toDate(data.deadline),
            items,
            total: calculateTotal(items),
        },
        history
    ));
}

async function updateOrderStatus(id, { status, trackingNumber }) {
    const current = await orderRepository.getOrderById(id);

    if (!current) {
        return null;
    }

    if (current.status === status) {
        return await withPhotoLinks(current);
    }

    checkStatusChange(current, status);

    const data = { status };

    // Товарителницата се пази, ако не е подадена нова.
    if (trackingNumber) {
        data.trackingNumber = trackingNumber;
    }

    return await withPhotoLinks(await orderRepository.updateOrder(id, data, [
        statusEntry(status, trackingNumber || current.trackingNumber),
    ]));
}

async function updateOrderPaid(id, isPaid) {
    const current = await orderRepository.getOrderById(id);

    if (!current) {
        return null;
    }

    if (current.isPaid === isPaid) {
        return await withPhotoLinks(current);
    }

    return await withPhotoLinks(await orderRepository.updateOrder(id, { isPaid }, [
        { message: isPaid ? 'Плащането е получено' : 'Плащането е отменено' },
    ]));
}

// „Изтрий“ в админа само архивира – поръчката остава в базата.
async function archiveOrder(id, by) {
    const current = await orderRepository.getOrderById(id);

    if (!current) {
        return null;
    }

    if (current.archivedAt) {
        return await withPhotoLinks(current);
    }

    return await withPhotoLinks(await orderRepository.updateOrder(
        id,
        { archivedAt: new Date(), archivedBy: by ?? null },
        [{ message: by ? `Поръчката е архивирана от ${by}` : 'Поръчката е архивирана' }]
    ));
}

async function restoreOrder(id, by) {
    const current = await orderRepository.getOrderById(id);

    if (!current) {
        return null;
    }

    if (!current.archivedAt) {
        return await withPhotoLinks(current);
    }

    return await withPhotoLinks(await orderRepository.updateOrder(
        id,
        { archivedAt: null, archivedBy: null },
        [{ message: by ? `Поръчката е възстановена от ${by}` : 'Поръчката е възстановена' }]
    ));
}

// Окончателно изтриване – само за вече архивирани поръчки (например тестови).
async function deleteOrder(id) {
    const order = await orderRepository.getOrderById(id);

    if (order && !order.archivedAt) {
        throw new OrderNotArchivedError();
    }

    const result = await orderRepository.deleteOrder(id);

    if (order && !order.photosDeletedAt) {
        try {
            await orderPhotoService.removeOrderPhotos(photoPaths(order));
        } catch (error) {
            console.error('Error removing order photos:', error);
        }
    }

    return result;
}

// ---------- Поръчка от сайта ----------

export class OrderValidationError extends Error {}

// Окончателно се трие само архивирана поръчка.
export class OrderNotArchivedError extends Error {
    constructor() {
        super('Първо архивирайте поръчката.');
    }
}

function checkPersonalization(fields, values, filesByField) {
    for (const field of fields) {
        const value = (values[field.id] ?? '').trim();
        const files = filesByField[field.id] ?? [];

        if (field.type === 'PHOTO') {
            if (field.required && files.length === 0) {
                throw new OrderValidationError(`Качете снимка за „${field.label}“.`);
            }

            if (files.length > (field.maxFiles ?? 1)) {
                throw new OrderValidationError(`„${field.label}“: до ${field.maxFiles ?? 1} снимки.`);
            }

            continue;
        }

        if (field.required && !value) {
            throw new OrderValidationError(`Попълнете „${field.label}“.`);
        }

        if (!value) {
            continue;
        }

        if (field.maxLength && value.length > field.maxLength) {
            throw new OrderValidationError(`„${field.label}“: до ${field.maxLength} символа.`);
        }

        if (field.type === 'DATE' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            throw new OrderValidationError(`„${field.label}“: невалидна дата.`);
        }

        if (field.type === 'CHOICE' && !field.options.includes(value)) {
            throw new OrderValidationError(`„${field.label}“: изберете от вариантите.`);
        }
    }
}

// Снимките пристигат като photos_<номер на продукта>_<id на полето>.
// Старият формат (един продукт) е photos_<id на полето> – това е продукт 0.
function groupOrderPhotos(files, items) {
    const groups = items.map(() => ({}));

    for (const file of files) {
        const match = /^photos_(?:(\d+)_)?(.+)$/.exec(file.fieldname);
        const index = match ? Number(match[1] ?? 0) : -1;
        const fieldId = match?.[2];
        const item = items[index];

        if (!item || !item.product.fields.some(field => field.id === fieldId && field.type === 'PHOTO')) {
            throw new OrderValidationError('Невалидна снимка.');
        }

        (groups[index][fieldId] ??= []).push(file);
    }

    return groups;
}

// Персонализацията на един продукт: текстовете от формата и качените снимки.
async function buildPersonalization(product, values, filesByField, folder, uploadedPaths) {
    const personalization = [];

    for (const field of product.fields) {
        if (field.type === 'PHOTO') {
            const photos = [];

            for (const file of filesByField[field.id] ?? []) {
                const photo = await orderPhotoService.uploadOrderPhoto(file, folder);
                uploadedPaths.push(photo.path);
                photos.push(photo);
            }

            if (photos.length > 0) {
                personalization.push({ fieldId: field.id, label: field.label, type: field.type, value: photos });
            }

            continue;
        }

        const value = (values[field.id] ?? '').trim();

        if (value) {
            personalization.push({ fieldId: field.id, label: field.label, type: field.type, value });
        }
    }

    return personalization;
}

async function createWebsiteOrder(data, files) {
    // Всеки продукт от количката трябва да съществува и да се продава.
    const productsById = new Map();
    const items = [];

    for (const item of data.items) {
        if (!productsById.has(item.productId)) {
            productsById.set(item.productId, await productRepository.getProductById(item.productId));
        }

        const product = productsById.get(item.productId);

        if (!product || !product.isActive) {
            throw new OrderValidationError(
                product
                    ? `„${product.name}“ вече не се предлага. Махнете го от количката.`
                    : 'Един от продуктите вече не се предлага. Махнете го от количката.'
            );
        }

        items.push({ ...item, product });
    }

    const filesByItem = groupOrderPhotos(files, items);

    items.forEach((item, index) => {
        try {
            checkPersonalization(item.product.fields, item.personalization, filesByItem[index]);
        } catch (error) {
            // При няколко продукта казваме и за кой е грешката.
            if (error instanceof OrderValidationError && items.length > 1) {
                throw new OrderValidationError(`${item.product.name}: ${error.message}`);
            }

            throw error;
        }
    });

    const delivery = data.delivery
        ? await resolveWebsiteDelivery(data.delivery)
        : { deliveryAddress: `${data.city}, ${data.office}` };

    const folder = `orders/${new Date().toISOString().slice(0, 10)}-${randomUUID()}`;
    const uploadedPaths = [];

    try {
        const orderItems = [];

        for (const [index, item] of items.entries()) {
            const personalization = await buildPersonalization(
                item.product,
                item.personalization,
                filesByItem[index],
                folder,
                uploadedPaths
            );

            orderItems.push({
                productId: item.product.id,
                name: item.product.name,
                quantity: item.quantity,
                // Цената е винаги от базата, не от браузъра.
                unitPrice: Number(item.product.price) || 0,
                personalization: personalization.length > 0 ? personalization : undefined,
            });
        }

        const order = await orderRepository.createOrder(
            {
                status: 'NEW',
                channel: 'WEBSITE',
                courier: 'ECONT',
                paymentMethod: 'CASH_ON_DELIVERY',
                customerName: data.customerName,
                customerPhone: data.customerPhone,
                customerEmail: data.customerEmail,
                contactMethod: data.contactMethod,
                ...delivery,
                deadline: toDate(data.deadline),
                notes: data.notes,
                substitutionConsent: data.substitutionConsent,
                privacyAcceptedAt: new Date(),
                attribution: data.attribution && Object.keys(data.attribution).length > 0 ? data.attribution : undefined,
                items: orderItems,
                total: calculateTotal(orderItems),
            },
            'Заявката е изпратена от сайта'
        );

        return order;
    } catch (error) {
        try {
            await orderPhotoService.removeOrderPhotos(uploadedPaths);
        } catch (removeError) {
            console.error('Error cleaning up order photos:', removeError);
        }

        throw error;
    }
}

// ---------- Еконт: доставка и товарителници ----------

export { EcontError };

// Адресът като текст – за списъка с поръчки и за Meta (градът е преди първата запетая).
function deliveryText(details) {
    if (details.type === 'OFFICE') {
        return `${details.city.name}, офис ${details.office.name} (${details.office.code})`;
    }

    const { quarter, street, num, other } = details.address;
    return [details.city.name, quarter && `кв. ${quarter}`, `${street} ${num}`, other].filter(Boolean).join(', ');
}

// Градът и офисът се взимат от списъците на Еконт – по номерата, които идват от формата.
async function resolveDelivery(delivery) {
    const city = await econtService.getCity(delivery.cityId);

    if (!city) {
        throw new OrderValidationError('Изберете град от списъка.');
    }

    const details = {
        type: delivery.type,
        city: { id: city.id, name: city.name, postCode: city.postCode },
    };

    if (delivery.type === 'OFFICE') {
        const office = await econtService.getOffice(delivery.officeCode);

        if (!office || office.cityId !== city.id) {
            throw new OrderValidationError('Изберете офис на Еконт от списъка.');
        }

        details.office = { code: office.code, name: office.name, address: office.address };
    } else {
        details.address = {
            quarter: delivery.quarter || '',
            street: delivery.street,
            num: delivery.num,
            other: delivery.other || '',
        };
    }

    return details;
}

async function resolveWebsiteDelivery(delivery) {
    const details = await resolveDelivery(delivery);
    return { deliveryDetails: details, deliveryAddress: deliveryText(details) };
}

function shipmentMoney(value) {
    return `${Number(value || 0).toFixed(2).replace('.', ',')} €`;
}

function orderNumberLabel(order) {
    return `ПС-${String(order.number).padStart(4, '0')}`;
}

const SHIPMENT_STATUSES = ['CONFIRMED', 'READY'];

async function shipmentOrder(id) {
    const order = await orderRepository.getOrderById(id);

    if (!order) {
        return null;
    }

    if (order.econtShipment) {
        throw new OrderValidationError(`Поръчката вече има товарителница № ${order.econtShipment.number}.`);
    }

    if (!SHIPMENT_STATUSES.includes(order.status)) {
        throw new OrderValidationError('Товарителница се създава за потвърдена поръчка, която още не е изпратена.');
    }

    return order;
}

// Цената от Еконт – без да се създава товарителница.
async function calculateShipment(id, options) {
    const order = await shipmentOrder(id);

    if (!order) {
        return null;
    }

    const delivery = await resolveDelivery(options.delivery);
    const result = await econtService.calculate({ ...options, delivery, orderNumber: orderNumberLabel(order) });

    return { ...result, environment: econtService.environment() };
}

async function createShipment(id, options) {
    const order = await shipmentOrder(id);

    if (!order) {
        return null;
    }

    const delivery = await resolveDelivery(options.delivery);
    const label = await econtService.createLabel({ ...options, delivery, orderNumber: orderNumberLabel(order) });

    const shipment = {
        number: label.number,
        environment: econtService.environment(),
        price: label.price,
        currency: label.currency,
        cdAmount: options.cdAmount,
        cdAgreement: options.cdAmount > 0 ? options.cdAgreement ?? null : null,
        items: options.items,
        payer: options.payer,
        smsNotification: options.smsNotification,
        size: options.size,
        dimensions: options.dimensions ?? null,
        weight: options.weight,
        packCount: options.packCount,
        description: options.description,
        pdfURL: label.pdfURL,
        createdAt: new Date().toISOString(),
    };

    const details = [
        `Товарителница № ${label.number} е създадена в Еконт`,
        `доставка ${shipmentMoney(label.price)}`,
        options.cdAmount > 0 ? `наложен платеж ${shipmentMoney(options.cdAmount)}` : 'без наложен платеж',
    ];

    if (shipment.environment !== 'production') {
        details.push('ТЕСТОВ сървър на Еконт');
    }

    try {
        return await withPhotoLinks(await orderRepository.updateOrder(
            id,
            {
                status: 'LABEL_CREATED',
                courier: 'ECONT',
                trackingNumber: label.number,
                econtShipment: shipment,
                deliveryDetails: delivery,
                deliveryAddress: deliveryText(delivery),
            },
            [
                { message: details.join(' · ') },
                statusEntry('LABEL_CREATED', label.number),
            ]
        ));
    } catch (error) {
        // Товарителницата е създадена, но поръчката не се записа – махаме я от Еконт.
        try {
            await econtService.deleteLabel(label.number);
        } catch (deleteError) {
            console.error(`Econt label ${label.number} was created but could not be deleted:`, deleteError.message);
        }

        throw error;
    }
}

// Анулиране: трие товарителницата в Еконт и връща поръчката в „Готова“.
// force – само от сайта, когато в Еконт вече я няма (например изтрита от e-Econt).
async function cancelShipment(id, { force = false } = {}) {
    const order = await orderRepository.getOrderById(id);

    if (!order) {
        return null;
    }

    const shipment = order.econtShipment;

    if (!shipment) {
        throw new OrderValidationError('Поръчката няма товарителница.');
    }

    let removedFromEcont = true;

    try {
        await econtService.deleteLabel(shipment.number);
    } catch (error) {
        if (!force) {
            throw error;
        }

        removedFromEcont = false;
    }

    const history = [{
        message: removedFromEcont
            ? `Товарителница № ${shipment.number} е анулирана в Еконт`
            : `Товарителница № ${shipment.number} е махната от поръчката (в Еконт не беше изтрита)`,
    }];

    const data = { econtShipment: null, trackingNumber: null };

    if (order.status === 'LABEL_CREATED') {
        data.status = 'READY';
        history.push(statusEntry('READY'));
    }

    return await withPhotoLinks(await orderRepository.updateOrder(id, data, history));
}

// Изтрива снимките на клиентите 30 дни след като поръчката е приключила.
const PHOTO_RETENTION_DAYS = 30;

async function cleanupOldOrderPhotos() {
    const cutoff = new Date(Date.now() - PHOTO_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const orders = await orderRepository.getOrdersForPhotoCleanup(cutoff);
    let removed = 0;

    for (const order of orders) {
        const paths = photoPaths(order);

        try {
            await orderPhotoService.removeOrderPhotos(paths);

            const items = order.items.map(item => ({
                id: item.id,
                personalization: Array.isArray(item.personalization)
                    ? item.personalization.map(entry => (
                        entry.type === 'PHOTO'
                            ? { ...entry, value: [], deleted: true }
                            : entry
                    ))
                    : item.personalization,
            }));

            await orderRepository.markPhotosDeleted(order.id, items);
            removed += paths.length;
        } catch (error) {
            console.error(`Error cleaning photos for order ${order.id}:`, error);
        }
    }

    return removed;
}

export default {
    countNewOrders,
    getAllOrders,
    getProductionOrders,
    getOrderById,
    createOrder,
    updateOrder,
    updateOrderStatus,
    updateOrderPaid,
    archiveOrder,
    restoreOrder,
    deleteOrder,
    createWebsiteOrder,
    cleanupOldOrderPhotos,
    calculateShipment,
    createShipment,
    cancelShipment,
};
