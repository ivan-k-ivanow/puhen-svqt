// Връзката с API-то на Еконт: градове и офиси за чекаута, цена и товарителници за админа.
//
// По подразбиране работи с ТЕСТОВИЯ сървър на Еконт – нищо не се изпраща и не се плаща.
// Реалният акаунт се ползва само с ECONT_ENV=production (и ECONT_USERNAME / ECONT_PASSWORD).
// Данните за достъп са само в .env / Render – никога в кода.

// Четем настройките при всяка заявка – .env може да се зареди след този файл.
const isProduction = () => process.env.ECONT_ENV === 'production';

const baseUrl = () => process.env.ECONT_BASE_URL
    || (isProduction() ? 'https://ee.econt.com/services' : 'https://demo.econt.com/ee/services');

// Публичният тестов акаунт от документацията на Еконт – само за тестовия сървър.
const DEMO_USERNAME = 'iasp-dev';
const DEMO_PASSWORD = '1Asp-dev';

const CURRENCY = 'EUR';
const CACHE_MS = 24 * 60 * 60 * 1000;

export class EcontError extends Error {}

function credentials() {
    const username = process.env.ECONT_USERNAME || (isProduction() ? '' : DEMO_USERNAME);
    const password = process.env.ECONT_PASSWORD || (isProduction() ? '' : DEMO_PASSWORD);

    if (!username || !password) {
        throw new EcontError('Липсват данните за Еконт (ECONT_USERNAME и ECONT_PASSWORD).');
    }

    return Buffer.from(`${username}:${password}`).toString('base64');
}

// Еконт връща грешката с вложени подробности (innerErrors) – събираме ги в едно изречение.
function errorMessage(data) {
    const messages = [];

    const walk = (error) => {
        if (!error) return;
        const message = String(error.message ?? '').trim();
        if (message && !messages.includes(message)) messages.push(message);
        (error.innerErrors ?? []).forEach(walk);
    };

    walk(data);
    return messages.join(' ');
}

async function request(method, body = {}) {
    let response;

    try {
        response = await fetch(`${baseUrl()}/${method}.json`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Basic ${credentials()}`,
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(20000),
        });
    } catch (error) {
        if (error instanceof EcontError) throw error;
        throw new EcontError('Еконт не отговаря. Опитайте отново след малко.');
    }

    const text = await response.text();
    let data;

    try {
        data = JSON.parse(text);
    } catch {
        throw new EcontError(`Неочакван отговор от Еконт (HTTP ${response.status}).`);
    }

    if (!response.ok) {
        throw new EcontError(errorMessage(data) || `Грешка от Еконт (HTTP ${response.status}).`);
    }

    return data;
}

// ---------- Градове и офиси (пазят се за един ден) ----------

const cache = new Map();

async function cached(key, load) {
    const hit = cache.get(key);

    if (hit && Date.now() - hit.at < CACHE_MS) {
        return hit.value;
    }

    // Една заявка към Еконт, дори да питат няколко клиента наведнъж.
    if (hit?.pending) {
        return hit.pending;
    }

    const pending = load()
        .then(value => {
            cache.set(key, { at: Date.now(), value });
            return value;
        })
        .catch(error => {
            // При грешка ползваме старите данни, ако ги има.
            if (hit?.value) {
                cache.set(key, { at: hit.at, value: hit.value });
                return hit.value;
            }

            cache.delete(key);
            throw error;
        });

    cache.set(key, { ...hit, pending });
    return pending;
}

function normalize(text) {
    return String(text ?? '')
        .toLowerCase()
        .replace(/^(гр\.|с\.|град|село)\s*/, '')
        .replace(/ё/g, 'е')
        .trim();
}

async function getAllOffices() {
    return cached('offices', async () => {
        const { offices = [] } = await request('Nomenclatures/NomenclaturesService.getOffices', { countryCode: 'BGR' });

        // Засега без Еконтомати – само офиси с гише.
        return offices
            .filter(office => office.code && !office.isAPS)
            .map(office => ({
                code: String(office.code),
                name: office.name,
                address: office.address?.fullAddress ?? '',
                cityId: office.address?.city?.id ?? null,
            }));
    });
}

async function getAllCities() {
    return cached('cities', async () => {
        const [{ cities = [] }, offices] = await Promise.all([
            request('Nomenclatures/NomenclaturesService.getCities', { countryCode: 'BGR' }),
            getAllOffices(),
        ]);

        const officeCount = new Map();
        offices.forEach(office => officeCount.set(office.cityId, (officeCount.get(office.cityId) ?? 0) + 1));

        return cities
            .filter(city => city.id && city.name)
            .map(city => ({
                id: city.id,
                name: city.name,
                postCode: city.postCode ?? '',
                regionName: city.regionName ?? '',
                offices: officeCount.get(city.id) ?? 0,
                key: normalize(city.name),
            }));
    });
}

function publicCity({ id, name, postCode, regionName, offices }) {
    return { id, name, postCode, regionName, offices };
}

// Търсене на град по начало на името. С onlyWithOffices – само градове с офис на Еконт.
async function searchCities(query, { onlyWithOffices = false, limit = 12 } = {}) {
    const key = normalize(query);

    if (key.length < 2) {
        return [];
    }

    const cities = await getAllCities();

    return cities
        .filter(city => city.key.startsWith(key) && (!onlyWithOffices || city.offices > 0))
        // Първо точното име, после градовете с повече офиси (големите), после по азбучен ред.
        .sort((a, b) =>
            (b.key === key) - (a.key === key)
            || b.offices - a.offices
            || a.name.localeCompare(b.name, 'bg')
        )
        .slice(0, limit)
        .map(publicCity);
}

async function getCity(cityId) {
    const cities = await getAllCities();
    const city = cities.find(item => item.id === Number(cityId));
    return city ? publicCity(city) : null;
}

async function getOfficesInCity(cityId) {
    const offices = await getAllOffices();

    return offices
        .filter(office => office.cityId === Number(cityId))
        .map(({ code, name, address }) => ({ code, name, address }))
        .sort((a, b) => a.name.localeCompare(b.name, 'bg'));
}

async function getOffice(code) {
    const offices = await getAllOffices();
    const office = offices.find(item => item.code === String(code));
    return office ? { code: office.code, name: office.name, address: office.address, cityId: office.cityId } : null;
}

// ---------- Подател ----------

// Профилът на фирмата в Еконт: подателят и споразуменията за наложен платеж.
async function getProfile() {
    return cached('profile', async () => {
        try {
            const data = await request('Profile/ProfileService.getClientProfiles', {});
            const profile = (data.profiles ?? []).find(item => (item.client ?? item)?.name);

            if (profile) {
                return { client: profile.client ?? profile, cdPayOptions: profile.cdPayOptions ?? [] };
            }
        } catch (error) {
            if (error instanceof EcontError) {
                console.error('Econt profile error:', error.message);
            } else {
                throw error;
            }
        }

        if (!process.env.ECONT_SENDER_NAME || !process.env.ECONT_SENDER_PHONE) {
            throw new EcontError('Профилът в Еконт не се зареди. Задайте ECONT_SENDER_NAME и ECONT_SENDER_PHONE.');
        }

        return {
            client: { name: process.env.ECONT_SENDER_NAME, phones: [process.env.ECONT_SENDER_PHONE] },
            cdPayOptions: [],
        };
    });
}

const PAY_METHODS = {
    bank: 'по банкова сметка',
    office: 'в офис на Еконт',
    door: 'на адрес',
};

// Споразуменията за наложен платеж – за избора в прозореца за товарителница.
function agreementsOf(profile) {
    return profile.cdPayOptions
        .filter(option => option?.num)
        .map(option => {
            const iban = option.IBAN ? ` ${String(option.IBAN).slice(0, 4)}…${String(option.IBAN).slice(-4)}` : '';
            const method = PAY_METHODS[option.method] ?? option.method ?? '';

            return {
                num: String(option.num),
                method: option.method ?? '',
                label: [String(option.num), method && `${method}${option.method === 'bank' ? iban : ''}`].filter(Boolean).join(' · '),
            };
        });
}

// Подателят е фирмата от профила в Еконт (както в e-Econt).
async function getSender() {
    const { client } = await getProfile();

    const agentName = process.env.ECONT_SENDER_AGENT;
    const agentPhone = process.env.ECONT_SENDER_AGENT_PHONE || client.phones?.[0];

    // В тестовата среда по подразбиране изпращаме от офис „София“ (1127).
    const officeCode = process.env.ECONT_SENDER_OFFICE || (isProduction() ? '' : '1127');

    if (!officeCode) {
        throw new EcontError('Задайте ECONT_SENDER_OFFICE – кодът на офиса, от който изпращате.');
    }

    return {
        client,
        agent: agentName ? { name: agentName, phones: agentPhone ? [agentPhone] : [] } : null,
        officeCode,
    };
}

// Настройките за прозореца: тестов/реален Еконт и споразуменията за наложен платеж.
async function getSettings() {
    let agreements = [];
    let profileError = null;

    try {
        agreements = agreementsOf(await getProfile());
    } catch (error) {
        if (!(error instanceof EcontError)) throw error;
        profileError = error.message;
    }

    const preferred = process.env.ECONT_CD_AGREEMENT;
    const defaultAgreement = agreements.find(item => item.num === preferred)?.num
        ?? agreements.find(item => item.method === 'bank')?.num
        ?? agreements[0]?.num
        ?? '';

    return { environment: environment(), agreements, defaultAgreement, profileError };
}

// ---------- Товарителница ----------

const SIZE_FIELDS = {
    S60: () => ({ sizeUnder60cm: true }),
    S90: () => ({ sizeUnder60cm: false }),
    CUSTOM: (dimensions) => ({
        shipmentDimensionsL: dimensions.l,
        shipmentDimensionsW: dimensions.w,
        shipmentDimensionsH: dimensions.h,
    }),
};

// 0888 123 456 / +359 888 123 456 → 0888123456
function normalizePhone(phone) {
    const digits = String(phone ?? '').replace(/[\s()-]/g, '');
    return digits.startsWith('+359') ? `0${digits.slice(4)}` : digits;
}

// options: { delivery, receiverName, receiverPhone, size, dimensions, weight, packCount, cdAmount, payer, smsNotification, description, orderNumber }
// delivery: { type: OFFICE, city, office } | { type: ADDRESS, city, address }
async function buildLabel(options) {
    const sender = await getSender();
    const { delivery } = options;
    const cod = options.cdAmount > 0;

    // Допълнителни услуги: SMS до получателя и наложен платеж.
    const services = {
        ...(options.smsNotification ? { smsNotification: true } : {}),
        ...(cod
            ? {
                cdAmount: options.cdAmount,
                cdType: 'get',
                cdCurrency: CURRENCY,
                ...(options.cdAgreement ? { cdPayOptionsTemplate: options.cdAgreement } : {}),
            }
            : {}),
    };

    const receiverPlace = delivery.type === 'OFFICE'
        ? { receiverOfficeCode: delivery.office.code }
        : {
            receiverAddress: {
                city: {
                    id: delivery.city.id,
                    name: delivery.city.name,
                    postCode: delivery.city.postCode,
                    country: { code3: 'BGR' },
                },
                quarter: delivery.address.quarter || undefined,
                street: delivery.address.street,
                num: delivery.address.num,
                other: delivery.address.other || undefined,
            },
        };

    return {
        senderClient: sender.client,
        ...(sender.agent ? { senderAgent: sender.agent } : {}),
        senderOfficeCode: sender.officeCode,
        receiverClient: { name: options.receiverName, phones: [normalizePhone(options.receiverPhone)] },
        ...receiverPlace,
        packCount: options.packCount,
        shipmentType: 'pack',
        weight: options.weight,
        ...SIZE_FIELDS[options.size](options.dimensions),
        shipmentDescription: options.description,
        ...(options.orderNumber ? { orderNumber: options.orderNumber } : {}),
        ...(Object.keys(services).length > 0 ? { services } : {}),
        // Наложен платеж „Онлайн продажби без касов апарат“: Еконт издава касовия бон от наше име
        // по електронния опис (описание, брой, цена) и изплаща по избраното споразумение.
        ...(cod
            ? {
                packingListType: 'digital',
                packingList: options.items.map(item => ({
                    inventoryNum: item.inventoryNum,
                    description: item.description,
                    weight: item.weight,
                    count: item.count,
                    price: item.price,
                })),
            }
            : {}),
        ...(options.payer === 'SENDER'
            ? { paymentSenderMethod: 'cash' }
            : { paymentReceiverMethod: 'cash' }),
    };
}

async function calculate(options) {
    const label = await buildLabel(options);
    const data = await request('Shipments/LabelService.createLabel', { label, mode: 'calculate' });

    return {
        price: Number(data.label?.totalPrice ?? 0),
        currency: data.label?.currency || CURRENCY,
    };
}

async function createLabel(options) {
    const label = await buildLabel(options);
    const data = await request('Shipments/LabelService.createLabel', { label, mode: 'create' });
    const number = data.label?.shipmentNumber;

    if (!number) {
        throw new EcontError('Еконт не върна номер на товарителницата.');
    }

    return {
        number: String(number),
        price: Number(data.label?.totalPrice ?? 0),
        currency: data.label?.currency || CURRENCY,
        pdfURL: data.label?.pdfURL ?? null,
    };
}

async function deleteLabel(number) {
    const data = await request('Shipments/LabelService.deleteLabels', { shipmentNumbers: [String(number)] });
    const result = (data.results ?? []).find(item => String(item.shipmentNum ?? number) === String(number));

    if (result?.error) {
        throw new EcontError(errorMessage(result.error) || 'Еконт не изтри товарителницата.');
    }
}

function environment() {
    return isProduction() ? 'production' : 'demo';
}

export default {
    environment,
    getSettings,
    searchCities,
    getCity,
    getOfficesInCity,
    getOffice,
    calculate,
    createLabel,
    deleteLabel,
};
