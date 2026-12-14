import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getOrders, updateOrderStatus } from '../../../../services/orders';
import {
    STATUSES,
    STATUS_LABELS,
    STATUS_TAB_LABELS,
    CLOSED_STATUSES,
    CHANNEL_LABELS,
    COURIER_LABELS,
    PAYMENT_LABELS,
    statusClass,
    formatOrderNumber,
    formatMoney,
    deadlineInfo,
    daysUntil,
} from '../../../../utils/orders';
import FilterBar from '../../filter-bar/FilterBar';
import '../orders.css';
import './OrderList.css';

function deliveryText(order) {
    const courier = COURIER_LABELS[order.courier];
    return order.trackingNumber ? `${courier} · № ${order.trackingNumber}` : courier;
}

function paymentText(order) {
    const method = PAYMENT_LABELS[order.paymentMethod];
    return order.isPaid ? `${method} · платено` : method;
}

const MONTH_NAMES = [
    'Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни',
    'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември',
];

function pad(number) {
    return String(number).padStart(2, '0');
}

// Месецът, в който е влязла поръчката, напр. „2026-11“ (по часа на компютъра).
function monthKey(value) {
    const date = new Date(value);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function monthLabel(key) {
    const [year, month] = key.split('-');
    return `${MONTH_NAMES[Number(month) - 1]} ${year}`;
}

// Кога е влязла поръчката – дата и час поотделно.
function orderedAt(value) {
    const date = new Date(value);
    return {
        date: `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`,
        time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    };
}

function ordersCountText(count) {
    return `${count} ${count === 1 ? 'поръчка' : 'поръчки'}`;
}

function shownText(count) {
    return `${count === 1 ? 'Показана' : 'Показани'} ${ordersCountText(count)}`;
}

const SORTS = [
    { value: 'deadline', label: 'Краен срок' },
    { value: 'newest', label: 'Най-нови' },
];

export default function OrderList() {
    const [orders, setOrders] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    // От таблото: /admin/orders?status=NEW отваря направо таба „Нови“.
    const [searchParams] = useSearchParams();
    const [tab, setTab] = useState(() => {
        const status = searchParams.get('status');
        return STATUSES.includes(status) ? status : 'active';
    });
    const [search, setSearch] = useState('');
    const [courier, setCourier] = useState('');
    const [month, setMonth] = useState('');
    const [channel, setChannel] = useState('');
    const [sort, setSort] = useState('deadline');

    useEffect(() => {
        async function loadOrders() {
            try {
                setOrders(await getOrders());
            } catch (err) {
                setError(err.message);
            } finally {
                setIsLoading(false);
            }
        }

        loadOrders();
    }, []);

    // Архивираните поръчки се виждат само в таб „Архивирани“.
    const liveOrders = useMemo(() => orders.filter(order => !order.archivedAt), [orders]);
    const activeOrders = liveOrders.filter(order => !CLOSED_STATUSES.includes(order.status));

    const urgentCount = activeOrders.filter(
        order => order.deadline && daysUntil(order.deadline) <= 3
    ).length;

    // Месеците, в които има поръчки – най-новият е първи.
    const monthOptions = useMemo(
        () => [...new Set(orders.map(order => monthKey(order.createdAt)))].sort().reverse(),
        [orders]
    );

    const monthAll = useMemo(
        () => (month ? orders.filter(order => monthKey(order.createdAt) === month) : orders),
        [orders, month]
    );

    const monthOrders = useMemo(() => monthAll.filter(order => !order.archivedAt), [monthAll]);
    const monthArchived = useMemo(() => monthAll.filter(order => order.archivedAt), [monthAll]);

    // Броят в табовете е за избрания месец.
    const tabs = [
        {
            value: 'active',
            label: 'Активни',
            count: monthOrders.filter(order => !CLOSED_STATUSES.includes(order.status)).length,
        },
        { value: 'all', label: 'Всички', count: monthOrders.length },
        ...STATUSES.map(status => ({
            value: status,
            label: STATUS_TAB_LABELS[status],
            count: monthOrders.filter(order => order.status === status).length,
        })),
        { value: 'archived', label: 'Архивирани', count: monthArchived.length },
    ];

    const handleMonthChange = value => {
        setMonth(value);

        // За месец обикновено искаме всички поръчки, не само активните.
        if (value && tab === 'active') {
            setTab('all');
        }
    };

    const visibleOrders = useMemo(() => {
        const query = search.trim().toLowerCase();
        const digits = query.replace(/\s/g, '');

        const source = tab === 'archived' ? monthArchived : monthOrders;

        const filtered = source.filter(order => {
            if (tab === 'active' && CLOSED_STATUSES.includes(order.status)) return false;
            if (!['active', 'all', 'archived'].includes(tab) && order.status !== tab) return false;
            if (courier && order.courier !== courier) return false;
            if (channel && order.channel !== channel) return false;

            if (query) {
                const matches =
                    order.customerName.toLowerCase().includes(query) ||
                    order.customerPhone.replace(/\s/g, '').includes(digits) ||
                    formatOrderNumber(order.number).toLowerCase().includes(query);

                if (!matches) return false;
            }

            return true;
        });

        return [...filtered].sort((a, b) => {
            if (sort === 'newest') {
                return new Date(b.createdAt) - new Date(a.createdAt);
            }

            // Поръчките без срок отиват най-отдолу.
            if (!a.deadline) return 1;
            if (!b.deadline) return -1;
            return new Date(a.deadline) - new Date(b.deadline);
        });
    }, [monthOrders, monthArchived, tab, search, courier, channel, sort]);

    // Обобщение на показаните поръчки. Отказаните не влизат в сумата.
    const summary = useMemo(() => {
        const counted = visibleOrders.filter(order => order.status !== 'CANCELLED');

        return {
            count: visibleOrders.length,
            cancelled: visibleOrders.length - counted.length,
            total: counted.reduce((sum, order) => sum + Number(order.total || 0), 0),
        };
    }, [visibleOrders]);

    const handleStatusChange = async (order, status) => {
        const previousStatus = order.status;

        // Сменяме веднага на екрана и връщаме, ако сървърът откаже.
        setOrders(current =>
            current.map(item => (item.id === order.id ? { ...item, status } : item))
        );

        try {
            await updateOrderStatus(order.id, status);
        } catch (err) {
            setError(err.message);
            setOrders(current =>
                current.map(item =>
                    item.id === order.id ? { ...item, status: previousStatus } : item
                )
            );
        }
    };

    return (
        <div className="orders-page">
            <div className="order-list-top">
                <div>
                    <h2>Поръчки</h2>
                    {!isLoading && (
                        <p className="orders-muted">
                            {activeOrders.length} активни · {urgentCount} със срок до 3 дни
                        </p>
                    )}
                </div>
            </div>

            <FilterBar
                idPrefix="order"
                label="Филтри за поръчките"
                view={{
                    key: 'status',
                    label: 'Статус',
                    value: tab,
                    defaultValue: 'active',
                    onChange: setTab,
                    options: tabs.map(item => ({ value: item.value, label: `${item.label} (${item.count})` })),
                }}
                search={search}
                onSearchChange={setSearch}
                searchPlaceholder="Име, телефон или номер"
                filters={[
                    {
                        key: 'month',
                        label: 'Месец',
                        value: month,
                        onChange: handleMonthChange,
                        options: [
                            { value: '', label: 'Всички' },
                            ...monthOptions.map(key => ({ value: key, label: monthLabel(key) })),
                        ],
                    },
                    {
                        key: 'channel',
                        label: 'Откъде',
                        value: channel,
                        onChange: setChannel,
                        options: [
                            { value: '', label: 'Отвсякъде' },
                            ...Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label })),
                        ],
                    },
                    {
                        key: 'courier',
                        label: 'Куриер',
                        value: courier,
                        onChange: setCourier,
                        options: [
                            { value: '', label: 'Всички' },
                            ...Object.entries(COURIER_LABELS).map(([value, label]) => ({ value, label })),
                        ],
                    },
                ]}
                sort={{
                    label: 'Подреди по',
                    value: sort,
                    defaultValue: 'deadline',
                    onChange: setSort,
                    options: SORTS,
                }}
                resultText={isLoading ? '' : shownText(visibleOrders.length)}
                showText={`Покажи ${ordersCountText(visibleOrders.length)}`}
            />

            {error && <p className="orders-message orders-message--error">{error}</p>}

            <div className="orders-card order-table">
                <div className="order-row order-row--head" aria-hidden="true">
                    <span>Номер</span>
                    <span>Дата</span>
                    <span>Клиент</span>
                    <span>Продукти</span>
                    <span className="order-qty">Брой</span>
                    <span>Краен срок</span>
                    <span>Статус</span>
                    <span>Доставка</span>
                    <span className="order-amount">Сума</span>
                </div>

                {isLoading && <p className="order-empty">Зареждане...</p>}

                {!isLoading && visibleOrders.length === 0 && (
                    <p className="order-empty">
                        {orders.length === 0
                            ? 'Още няма поръчки. Добавете първата от „+ Ново“ в менюто.'
                            : 'Няма поръчки, които отговарят на търсенето.'}
                    </p>
                )}

                {visibleOrders.map(order => {
                    const due = deadlineInfo(order);
                    const created = orderedAt(order.createdAt);
                    const [firstItem, ...otherItems] = order.items;
                    const pieces = order.items.reduce((sum, item) => sum + (item.quantity || 1), 0);

                    return (
                        <div className="order-row" key={order.id}>
                            <Link to={`/admin/orders/${order.id}`} className="order-number">
                                {formatOrderNumber(order.number)}
                            </Link>

                            <div className="order-cell order-date" title="Кога е влязла поръчката">
                                <span>{created.date}</span>
                                <span className="order-sub">{created.time}</span>
                            </div>

                            <div className="order-cell">
                                <span className="order-ellipsis">{order.customerName}</span>
                                <span className="order-sub">
                                    {order.customerPhone} · {CHANNEL_LABELS[order.channel]}
                                    {order.attribution?.consent === 'internal' && ' · тест'}
                                </span>
                            </div>

                            <div className="order-cell">
                                <span className="order-ellipsis">
                                    {firstItem?.name}
                                    {firstItem && firstItem.quantity > 1 && ` ×${firstItem.quantity}`}
                                </span>
                                {otherItems.length > 0 && (
                                    <span className="order-sub order-ellipsis">
                                        + {otherItems.length} още: {otherItems.map(item => item.name).join(', ')}
                                    </span>
                                )}
                            </div>

                            <div className="order-cell order-qty" title="Общ брой продукти в поръчката">
                                <span>{pieces} бр.</span>
                            </div>

                            <div className="order-cell">
                                <span className={due.className}>{due.text}</span>
                                {due.date && <span className="order-sub">{due.date}</span>}
                            </div>

                            <div>
                                <label htmlFor={`status-${order.id}`} className="visually-hidden">
                                    Статус на {formatOrderNumber(order.number)}
                                </label>
                                <select
                                    id={`status-${order.id}`}
                                    className={`order-status-select ${statusClass(order.status)}`}
                                    value={order.status}
                                    onChange={event => handleStatusChange(order, event.target.value)}
                                >
                                    {STATUSES.map(status => (
                                        <option key={status} value={status}>
                                            {STATUS_LABELS[status]}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="order-cell">
                                <span className="order-ellipsis">{deliveryText(order)}</span>
                            </div>

                            <div className="order-cell order-amount">
                                <span>{formatMoney(order.total)}</span>
                                <span className="order-sub">{paymentText(order)}</span>
                            </div>
                        </div>
                    );
                })}

                {!isLoading && visibleOrders.length > 0 && (
                    <div className="order-summary">
                        <div>
                            Общо: <strong>{ordersCountText(summary.count)}</strong>
                            {summary.cancelled > 0 && (
                                <span className="order-sub order-summary-note">
                                    Отказаните ({summary.cancelled}) не влизат в сумата
                                </span>
                            )}
                        </div>
                        <div className="order-summary-total">
                            Обща сума: <strong>{formatMoney(summary.total)}</strong>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
