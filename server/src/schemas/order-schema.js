import * as zod from 'zod';

export const ORDER_STATUSES = [
    'NEW',
    'CONFIRMED',
    'READY',
    'LABEL_CREATED',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
];

export const ORDER_CHANNELS = ['INSTAGRAM', 'FACEBOOK', 'TIKTOK', 'WEBSITE', 'PHONE', 'OTHER'];
export const COURIERS = ['ECONT', 'SPEEDY', 'PICKUP'];
export const PAYMENT_METHODS = ['CASH_ON_DELIVERY', 'BANK_TRANSFER', 'CASH'];

// 0 + 9 цифри (10 общо) или +359 + 9 цифри.
export function isBulgarianPhone(phone) {
    return /^(?:0|\+359)\d{9}$/.test(String(phone).replace(/[\s()-]/g, ''));
}


// Празен текст от формата се записва като null.
const optionalText = (max) =>
    zod
        .string()
        .trim()
        .max(max)
        .optional()
        .nullable()
        .transform(value => (value ? value : null));

// Персонализацията от сайта се връща непроменена при редакция на поръчката.
const personalizationSchema = zod
    .array(
        zod.object({
            fieldId: zod.string().optional().nullable(),
            label: zod.string(),
            type: zod.string(),
            value: zod.any(),
        })
    )
    .optional()
    .nullable();

const orderItemSchema = zod.object({
    productId: zod.string().uuid().optional().nullable(),
    name: zod.string().trim().min(1, 'Изберете продукт').max(150),
    quantity: zod.coerce.number().int().min(1, 'Броят трябва да е поне 1'),
    unitPrice: zod.coerce.number().min(0, 'Цената не може да е отрицателна'),
    personalization: personalizationSchema,
});

const orderFields = {
    customerName: zod
        .string()
        .trim()
        .min(2, 'Името трябва да съдържа поне 2 символа')
        .max(100),
    customerPhone: zod
        .string()
        .trim()
        .min(6, 'Невалиден телефон')
        .max(30),
    channel: zod.enum(ORDER_CHANNELS),
    courier: zod.enum(COURIERS),
    deliveryAddress: optionalText(300),
    paymentMethod: zod.enum(PAYMENT_METHODS),
    deadline: zod
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Невалидна дата')
        .optional()
        .nullable()
        .or(zod.literal(''))
        .transform(value => (value ? value : null)),
    notes: optionalText(2000),
    items: zod.array(orderItemSchema).min(1, 'Добавете поне един продукт'),
};

export const createOrderSchema = zod.object(orderFields);

// При редакция се променят и полетата, които ги няма при създаване.
export const updateOrderSchema = zod.object({
    ...orderFields,
    status: zod.enum(ORDER_STATUSES),
    trackingNumber: optionalText(50),
    isPaid: zod.boolean(),
});

export const updateOrderStatusSchema = zod.object({
    status: zod.enum(ORDER_STATUSES),
    trackingNumber: optionalText(50),
});

export const updateOrderPaidSchema = zod.object({
    isPaid: zod.boolean(),
});

// Доставка до офис или адрес – градът и офисът са от списъците на Еконт.
const optionalPart = (max) => zod.string().trim().max(max).optional().nullable().transform(value => value || '');

export const econtDeliverySchema = zod.discriminatedUnion('type', [
    zod.object({
        type: zod.literal('OFFICE'),
        cityId: zod.coerce.number().int().positive('Изберете град'),
        officeCode: zod.string().trim().min(1, 'Изберете офис на Еконт').max(20),
    }),
    zod.object({
        type: zod.literal('ADDRESS'),
        cityId: zod.coerce.number().int().positive('Изберете град'),
        quarter: optionalPart(100),
        street: zod.string().trim().min(2, 'Въведете улица').max(150),
        num: zod.string().trim().min(1, 'Въведете номер').max(20),
        other: optionalPart(150),
    }),
], { error: () => 'Изберете доставка до офис или до адрес.' });

// Поръчка от формата на сайта.
export const CONTACT_METHODS = ['CALL', 'VIBER', 'MESSENGER'];

// Най-много продукти (редове от количката) в една поръчка от сайта.
export const MAX_WEBSITE_ORDER_ITEMS = 20;

const websiteOrderItemSchema = zod.object({
    productId: zod.string().uuid('Невалиден продукт'),
    quantity: zod.coerce.number().int().min(1).max(500).default(1),
    personalization: zod.record(zod.string(), zod.string().max(2000)).default({}),
});

export const websiteOrderSchema = zod.object({
    // Продуктите от количката – всеки със своята персонализация.
    items: zod
        .array(websiteOrderItemSchema)
        .min(1, 'Количката е празна.')
        .max(MAX_WEBSITE_ORDER_ITEMS, `Може да поръчате до ${MAX_WEBSITE_ORDER_ITEMS} продукта наведнъж.`)
        .optional(),
    // Старият формат – един продукт. Остава, докато в браузърите има отворена старата версия на сайта.
    productId: zod.string().uuid('Невалиден продукт').optional(),
    quantity: zod.coerce.number().int().min(1).max(500).default(1),
    personalization: zod.record(zod.string(), zod.string().max(2000)).default({}),
    customerName: zod
        .string()
        .trim()
        .min(2, 'Въведете име и фамилия')
        .max(100),
    customerPhone: zod
        .string()
        .trim()
        .max(30)
        .refine(isBulgarianPhone, 'Въведете телефон с 10 цифри, напр. 0888 123 456'),
    customerEmail: zod
        .string()
        .trim()
        .max(150)
        .optional()
        .nullable()
        .transform(value => (value ? value : null))
        .refine(value => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'Въведете валиден имейл'),
    contactMethod: zod.enum(CONTACT_METHODS),
    // Доставка, избрана от списъците на Еконт.
    delivery: econtDeliverySchema.optional(),
    // Старият формат – град и офис като текст (докато в браузърите има стара версия на сайта).
    city: zod.string().trim().max(80).optional(),
    office: zod.string().trim().max(150).optional(),
    deadline: zod
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Невалидна дата')
        .optional()
        .nullable()
        .or(zod.literal(''))
        .transform(value => (value ? value : null)),
    notes: optionalText(1000),
    substitutionConsent: zod.boolean().default(false),
    privacyAccepted: zod.literal(true, { message: 'Трябва да приемете политиката за поверителност' }),
    // Скрито поле срещу ботове – хората не го виждат и не го попълват.
    website: zod.string().max(0, 'Невалидни данни.').optional().or(zod.literal('')),
    attribution: zod
        .record(zod.string(), zod.string().max(500))
        .optional()
        .nullable(),
}).transform(({ productId, quantity, personalization, items, ...rest }, context) => {
    // И двата формата стават списък с продукти.
    const list = items ?? (productId ? [{ productId, quantity, personalization }] : null);

    if (!list) {
        context.addIssue({ code: 'custom', message: 'Количката е празна.', path: ['items'] });
        return zod.NEVER;
    }

    if (!rest.delivery && ((rest.city ?? '').length < 2 || (rest.office ?? '').length < 2)) {
        context.addIssue({ code: 'custom', message: 'Изберете град и офис на Еконт.', path: ['delivery'] });
        return zod.NEVER;
    }

    return { ...rest, items: list };
});

// ---------- Товарителница в Еконт (от админа) ----------

export const SHIPMENT_SIZES = ['S60', 'S90', 'CUSTOM'];

export const shipmentSchema = zod.object({
    delivery: econtDeliverySchema,
    receiverName: zod.string().trim().min(2, 'Въведете името на получателя').max(100),
    receiverPhone: zod
        .string()
        .trim()
        .max(30)
        .refine(isBulgarianPhone, 'Въведете телефон с 10 цифри, напр. 0888 123 456'),
    size: zod.enum(SHIPMENT_SIZES),
    dimensions: zod
        .object({
            l: zod.coerce.number().positive('Въведете дължина').max(500),
            w: zod.coerce.number().positive('Въведете ширина').max(500),
            h: zod.coerce.number().positive('Въведете височина').max(500),
        })
        .optional()
        .nullable(),
    weight: zod.coerce.number().positive('Въведете тегло').max(1000),
    packCount: zod.coerce.number().int().min(1).max(50).default(1),
    // С наложен платеж: сумата е сборът от описа (той излиза на касовия бон).
    cod: zod.boolean().default(false),
    items: zod
        .array(zod.object({
            // В e-Econt „№ на артикул“ и „Тегло“ са задължителни в бързия опис.
            inventoryNum: zod.string().trim().min(1, 'Въведете № на артикул').max(50),
            description: zod.string().trim().min(2, 'Въведете описание на артикула').max(150),
            weight: zod.coerce.number().positive('Въведете тегло на артикула').max(1000),
            count: zod.coerce.number().int('Броят трябва да е цяло число').min(1, 'Поне 1 брой').max(1000),
            price: zod.coerce.number().min(0, 'Цената не може да е отрицателна').max(100000),
        }))
        .max(50, 'Най-много 50 реда в описа.')
        .default([]),
    cdAgreement: zod.string().trim().max(40).optional().nullable(),
    payer: zod.enum(['RECEIVER', 'SENDER']).default('RECEIVER'),
    // SMS известие от Еконт до получателя (платена услуга – влиза в цената на доставката).
    smsNotification: zod.boolean().default(true),
    description: zod.string().trim().min(2, 'Въведете описание').max(150),
}).refine(data => data.size !== 'CUSTOM' || data.dimensions, {
    message: 'Въведете размерите на пратката.',
    path: ['dimensions'],
}).refine(data => !data.cod || data.items.length > 0, {
    message: 'Добавете поне един ред в описа за наложения платеж.',
    path: ['items'],
}).transform(data => {
    const cdAmount = data.cod
        ? Math.round(data.items.reduce((sum, item) => sum + item.count * item.price, 0) * 100) / 100
        : 0;

    return { ...data, cdAmount, items: data.cod ? data.items : [] };
}).refine(data => !data.cod || data.cdAmount > 0, {
    message: 'Сумата на наложения платеж трябва да е над 0.',
    path: ['items'],
});
