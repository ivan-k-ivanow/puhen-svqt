import dashboardRepository from '../repositories/dashboard-repository.js';
import { classifyAttribution } from '../utils/attribution.js';

// Дните се броят по българско време, независимо къде работи сървърът.
const TIME_ZONE = 'Europe/Sofia';
const DAY_MS = 86400000;
const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

export class DashboardRangeError extends Error {}

// 'YYYY-MM-DD' на датата по българско време.
export function dayKey(date) {
    return DAY_FORMAT.format(date);
}

function keyToUtc(key) {
    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
}

function addDays(key, days) {
    return new Date(keyToUtc(key) + days * DAY_MS).toISOString().slice(0, 10);
}

function daysBetween(from, to) {
    return Math.round((keyToUtc(to) - keyToUtc(from)) / DAY_MS);
}

const isTestOrder = order => order.attribution?.consent === 'internal';
const money = value => Math.round(Number(value || 0) * 100) / 100;

// Кратко име за списъците: „Мария Петрова“ → „Мария П.“
function shortName(name) {
    const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2) return parts[0] ?? '';
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

// „Днес“: какво чака действие сега, независимо от избрания период.
async function getToday() {
    const orders = await dashboardRepository.getOpenOrders();
    const today = dayKey(new Date());
    const soon = addDays(today, 3);
    const week = addDays(today, 7);
    const deadlineKey = order => (order.deadline ? order.deadline.toISOString().slice(0, 10) : null);
    const notShipped = ['NEW', 'CONFIRMED', 'READY', 'LABEL_CREATED'];

    const newOrders = orders.filter(order => order.status === 'NEW');
    const oldestNew = newOrders.reduce((oldest, order) => (!oldest || order.createdAt < oldest ? order.createdAt : oldest), null);

    const dueSoon = orders.filter(order => notShipped.includes(order.status) && deadlineKey(order) && deadlineKey(order) <= soon);

    const production = orders.filter(order => order.status === 'CONFIRMED');
    const productionItems = production.flatMap(order => order.items);

    const ready = orders.filter(order => order.status === 'READY');
    const shipped = orders.filter(order => order.status === 'SHIPPED' && order.paymentMethod === 'CASH_ON_DELIVERY' && !order.isPaid);

    const upcoming = orders
        .filter(order => notShipped.includes(order.status) && deadlineKey(order) && deadlineKey(order) <= week)
        .sort((a, b) => deadlineKey(a).localeCompare(deadlineKey(b)) || a.number - b.number)
        .slice(0, 8)
        .map(order => {
            const [first, ...rest] = order.items;
            const pieces = order.items.reduce((sum, item) => sum + item.quantity, 0);
            return {
                id: order.id,
                number: order.number,
                status: order.status,
                deadline: deadlineKey(order),
                daysLeft: daysBetween(today, deadlineKey(order)),
                customer: shortName(order.customerName),
                summary: first
                    ? `${first.name}${first.quantity > 1 ? ` ×${first.quantity}` : ''}${rest.length ? ` и още ${pieces - first.quantity}` : ''}`
                    : '',
            };
        });

    return {
        today,
        newOrders: { count: newOrders.length, oldestAt: oldestNew },
        dueSoon: {
            count: dueSoon.length,
            overdue: dueSoon.filter(order => deadlineKey(order) < today).length,
            notReady: dueSoon.filter(order => ['NEW', 'CONFIRMED'].includes(order.status)).length,
        },
        production: {
            pieces: productionItems.reduce((sum, item) => sum + item.quantity, 0),
            products: new Set(productionItems.map(item => item.productId ?? item.name)).size,
        },
        toShip: {
            withoutLabel: ready.filter(order => order.courier !== 'PICKUP').length,
            withLabel: orders.filter(order => order.status === 'LABEL_CREATED').length,
            pickup: ready.filter(order => order.courier === 'PICKUP').length,
        },
        codInTransit: {
            count: shipped.length,
            amount: money(shipped.reduce((sum, order) => sum + Number(order.total || 0), 0)),
        },
        upcoming,
    };
}

const CHANNEL_KEYS = ['INSTAGRAM', 'FACEBOOK', 'TIKTOK', 'PHONE', 'OTHER'];

// Обобщение за група поръчки (без отказаните и, по избор, без личното вземане).
function summarize(orders, withPickup) {
    const scope = withPickup ? orders : orders.filter(order => order.courier !== 'PICKUP');
    const counted = scope.filter(order => order.status !== 'CANCELLED');
    return {
        counted,
        revenue: money(counted.reduce((sum, order) => sum + Number(order.total || 0), 0)),
        orders: counted.length,
        cancelled: scope.length - counted.length,
    };
}

// Същата дата година по-рано (29 февруари → 28 февруари).
function minusYear(key) {
    const [year, month, day] = key.split('-').map(Number);
    const last = new Date(Date.UTC(year - 1, month, 0)).getUTCDate();
    return `${year - 1}-${String(month).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

// Резултатите за периода from..to (включително), заедно с период за сравнение:
// същия по дължина период точно преди него, или (compare = 'year') същите дати година по-рано.
async function getResults({ from, to, withPickup, compare }) {
    // Само истински дати – 2026-02-30 не минава.
    const isDay = key => /^\d{4}-\d{2}-\d{2}$/.test(key) && addDays(key, 0) === key;
    if (!isDay(from) || !isDay(to)) throw new DashboardRangeError('Невалиден период.');
    if (from > to) throw new DashboardRangeError('Началото на периода е след края му.');

    const length = daysBetween(from, to) + 1;
    if (length > 1100) throw new DashboardRangeError('Периодът е твърде дълъг.');

    const byYear = compare === 'year';
    const prevFrom = byYear ? minusYear(from) : addDays(from, -length);
    const prevTo = byYear ? minusYear(to) : addDays(from, -1);

    // С един ден резерв от двете страни – после филтрираме по българската дата.
    const all = await dashboardRepository.getOrdersCreatedBetween(
        new Date(keyToUtc(prevFrom) - DAY_MS),
        new Date(keyToUtc(to) + 2 * DAY_MS),
    );
    const orders = all.filter(order => !isTestOrder(order)).map(order => ({ ...order, day: dayKey(order.createdAt) }));

    const current = orders.filter(order => order.day >= from && order.day <= to);
    const previous = orders.filter(order => order.day >= prevFrom && order.day <= prevTo);

    const cur = summarize(current, withPickup);
    const prev = summarize(previous, withPickup);

    // Графика: по дни до 2 месеца, иначе по месеци.
    const byMonth = length > 62;
    const buckets = new Map();
    if (byMonth) {
        for (let key = `${from.slice(0, 7)}-01`; key.slice(0, 7) <= to.slice(0, 7); key = addDays(key, 32).slice(0, 8) + '01') {
            buckets.set(key.slice(0, 7), { key: key.slice(0, 7), revenue: 0, orders: 0 });
        }
    } else {
        for (let key = from; key <= to; key = addDays(key, 1)) {
            buckets.set(key, { key, revenue: 0, orders: 0 });
        }
    }
    for (const order of cur.counted) {
        const bucket = buckets.get(byMonth ? order.day.slice(0, 7) : order.day);
        if (bucket) {
            bucket.revenue = money(bucket.revenue + Number(order.total || 0));
            bucket.orders += 1;
        }
    }

    // Откъде идват поръчките.
    const site = { meta: 0, google: 0, tiktok: 0, other_ads: 0, organic: 0 };
    const messages = Object.fromEntries(CHANNEL_KEYS.map(key => [key, 0]));
    let metaRevenue = 0;
    for (const order of cur.counted) {
        if (order.channel === 'WEBSITE') {
            const { source } = classifyAttribution(order.attribution);
            site[source] += 1;
            if (source === 'meta') metaRevenue += Number(order.total || 0);
        } else if (messages[order.channel] !== undefined) {
            messages[order.channel] += 1;
        }
    }

    // Най-продавани продукти по бройки.
    const products = new Map();
    for (const order of cur.counted) {
        for (const item of order.items) {
            const key = item.productId ?? `name:${item.name}`;
            const entry = products.get(key) ?? {
                name: item.product?.name ?? item.name,
                code: item.product?.code ?? null,
                quantity: 0,
                revenue: 0,
            };
            entry.quantity += item.quantity;
            entry.revenue = money(entry.revenue + item.quantity * Number(item.unitPrice || 0));
            products.set(key, entry);
        }
    }
    const topProducts = [...products.values()]
        .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
        .slice(0, 5);

    const pickupOrders = current.filter(order => order.status !== 'CANCELLED' && order.courier === 'PICKUP');

    return {
        from,
        to,
        withPickup,
        previous: { from: prevFrom, to: prevTo, compare: byYear ? 'year' : 'period', revenue: prev.revenue, orders: prev.orders, cancelled: prev.cancelled },
        revenue: cur.revenue,
        orders: cur.orders,
        cancelled: cur.cancelled,
        pickup: {
            orders: pickupOrders.length,
            revenue: money(pickupOrders.reduce((sum, order) => sum + Number(order.total || 0), 0)),
        },
        series: { unit: byMonth ? 'month' : 'day', points: [...buckets.values()] },
        channels: { site, messages, metaRevenue: money(metaRevenue) },
        topProducts,
    };
}

export default {
    getToday,
    getResults,
};
