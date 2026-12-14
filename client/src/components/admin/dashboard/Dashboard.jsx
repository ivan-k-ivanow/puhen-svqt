import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { getDashboardResults, getDashboardToday } from '../../../services/dashboard';
import { STATUS_LABELS, formatOrderNumber, statusClass } from '../../../utils/orders';
import { productCode } from '../../../utils/catalog';
import {
    MONTHS,
    WEEKDAYS,
    addDays,
    dayKeyOf,
    parseKey,
    presetRange,
    rangeText,
    todayKey,
    weekday,
} from '../../../utils/dates';
import DateRangePicker from './DateRangePicker';
import RevenueChart from './RevenueChart';
import { countDelta, money0, money2, ordersWord, percentDelta } from './format';
import '../orders/orders.css';
import './Dashboard.css';

const MOBILE_QUERY = '(max-width: 640px)';

function useIsMobile() {
    return useSyncExternalStore(
        callback => {
            const media = window.matchMedia(MOBILE_QUERY);
            media.addEventListener('change', callback);
            return () => media.removeEventListener('change', callback);
        },
        () => window.matchMedia(MOBILE_QUERY).matches,
        () => false,
    );
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const SVG = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
};

const ICONS = {
    mail: <svg {...SVG}><path d="M4 6h16v12H4z" /><path d="M4 7l8 6 8-6" /></svg>,
    clock: <svg {...SVG}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2" /><path d="M9 2h6" /></svg>,
    tools: <svg {...SVG}><path d="M4 20l6-6" /><path d="M14.5 4.5l5 5-7 7-5-5z" /><path d="M13 8l3 3" /></svg>,
    box: <svg {...SVG}><path d="M3 7l9-4 9 4v10l-9 4-9-4z" /><path d="M3 7l9 4 9-4M12 11v10" /></svg>,
    cash: <svg {...SVG}><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 9v.01M18 15v.01" /></svg>,
    ads: <svg {...SVG}><path d="M3 11v2a1 1 0 001 1h3l6 4V6L7 10H4a1 1 0 00-1 1z" /><path d="M17 9a4 4 0 010 6" /><path d="M19.5 6.5a8 8 0 010 11" /></svg>,
    late: <svg {...SVG} width="14" height="14" strokeWidth="2.4"><path d="M12 8v5M12 16.5h.01" /><circle cx="12" cy="12" r="9" /></svg>,
};

function ActCard({ to, icon, label, value, sub, go, warn, wide }) {
    return (
        <Link to={to} className={`orders-card dash-act ${warn ? 'is-warn' : ''} ${wide ? 'dash-act--wide' : ''}`}>
            <span className="dash-act-top">
                <span className="dash-act-label">{label}</span>
                <span className="dash-act-ic">{icon}</span>
            </span>
            <span className="dash-act-n">{value}</span>
            <span className="dash-act-sub">{sub}</span>
            <span className="dash-act-go">{go}</span>
        </Link>
    );
}

// „от вчера, 18:20“
function sinceText(iso, today) {
    const date = new Date(iso);
    const key = dayKeyOf(date);
    const time = new Intl.DateTimeFormat('bg-BG', { timeZone: 'Europe/Sofia', hour: '2-digit', minute: '2-digit' }).format(date);
    const { day, month } = parseKey(key);

    if (key === today) return `от днес, ${time}`;
    if (key === addDays(today, -1)) return `от вчера, ${time}`;

    return `от ${day} ${MONTHS[month]}`;
}

function Today({ data, today, isMobile }) {
    const { newOrders, dueSoon, production, toShip, codInTransit } = data;
    const shipCount = toShip.withoutLabel + toShip.withLabel;

    return (
        <section className="dash-section" aria-labelledby="dash-today">
            <h2 id="dash-today" className="dash-sec-title">Днес</h2>
            <div className="dash-acts">
                <ActCard
                    to="/admin/orders?status=NEW"
                    icon={ICONS.mail}
                    label="Нови за потвърждаване"
                    value={newOrders.count}
                    sub={newOrders.count ? `най-старата е ${sinceText(newOrders.oldestAt, today)}` : 'Няма нови поръчки'}
                    go="Към новите поръчки"
                />
                <ActCard
                    to="/admin/orders"
                    icon={ICONS.clock}
                    label="Срок до 3 дни"
                    value={dueSoon.count}
                    warn={dueSoon.count > 0}
                    sub={dueSoon.count === 0 ? 'Няма спешни поръчки' : (
                        <>
                            {dueSoon.overdue > 0 && (
                                <span className="dash-late">
                                    {ICONS.late}
                                    {dueSoon.overdue} {dueSoon.overdue === 1 ? 'просрочена' : 'просрочени'}
                                </span>
                            )}
                            {dueSoon.overdue > 0 && !isMobile && ' · '}
                            {(!isMobile || dueSoon.overdue === 0) && (
                                dueSoon.notReady ? `${dueSoon.notReady} още не ${dueSoon.notReady === 1 ? 'е готова' : 'са готови'}` : 'всички са готови'
                            )}
                        </>
                    )}
                    go="Виж сроковете"
                />
                <ActCard
                    to="/admin/production"
                    icon={ICONS.tools}
                    label="За изработка"
                    value={`${production.pieces} бр.`}
                    wide={isMobile}
                    sub={production.pieces
                        ? `от ${plural(production.products, 'продукт', 'продукта')} за потвърдените поръчки`
                        : 'Няма потвърдени поръчки за правене'}
                    go="Отвори изработката"
                />
                <ActCard
                    to="/admin/orders?status=READY"
                    icon={ICONS.box}
                    label="За изпращане"
                    value={shipCount}
                    sub={(
                        <>
                            {shipCount === 0
                                ? 'Няма готови за куриер'
                                : `${toShip.withoutLabel} без товарителница${toShip.withLabel && !isMobile ? ` · ${toShip.withLabel} с товарителница` : ''}`}
                            {toShip.pickup > 0 && <span className="dash-block">+ {toShip.pickup} за лично вземане</span>}
                        </>
                    )}
                    go={toShip.withoutLabel ? 'Създай товарителници' : 'Към готовите'}
                />
                <ActCard
                    to="/admin/orders?status=SHIPPED"
                    icon={ICONS.cash}
                    label="Наложен платеж по път"
                    value={money2(codInTransit.amount)}
                    sub={codInTransit.count ? `в ${plural(codInTransit.count, 'изпратена пратка', 'изпратени пратки')}` : 'Няма пратки по път'}
                    go="Към изпратените"
                />
            </div>
        </section>
    );
}

function Kpi({ label, value, delta, note, hero }) {
    return (
        <div className={`orders-card dash-kpi ${hero ? 'dash-kpi--hero' : ''}`}>
            <span className="dash-kpi-l">{label}</span>
            <span className="dash-kpi-v">{value}</span>
            <span className={`dash-delta is-${delta.cls}`}>
                {delta.text} {note && <span>{note}</span>}
            </span>
        </div>
    );
}

function ChannelRow({ name, value, total, max, isAds }) {
    const share = total ? Math.round((value / total) * 100) : 0;
    const title = `${name}: ${ordersWord(value)} (${share}%)`;

    return (
        <div className={`dash-ch-row ${isAds ? 'is-ads' : ''}`} title={title}>
            <span>{name}</span>
            <span className="dash-ch-track" role="img" aria-label={title}>
                <span className="dash-ch-fill" style={{ width: `${(value / max) * 100}%` }} />
            </span>
            <span className="dash-ch-v">{share}%</span>
        </div>
    );
}

const SITE_ROWS = [
    ['meta', 'Meta реклама', true],
    ['google', 'Google реклама', true],
    ['tiktok', 'TikTok реклама', true],
    ['other_ads', 'Друга реклама', true],
    ['organic', 'Органично', false],
];

const MESSAGE_ROWS = [
    ['INSTAGRAM', 'Instagram'],
    ['FACEBOOK', 'Facebook'],
    ['TIKTOK', 'TikTok'],
    ['PHONE', 'Телефон'],
    ['OTHER', 'Друго'],
];

function Channels({ channels, revenue, periodText, isMobile }) {
    const { site, messages, metaRevenue } = channels;
    // Meta и органично се показват винаги, другите реклами – само ако ги има.
    const siteRows = SITE_ROWS.filter(([key]) => key === 'meta' || key === 'organic' || site[key] > 0);
    const messageRows = MESSAGE_ROWS
        .filter(([key]) => messages[key] > 0)
        .sort((a, b) => messages[b[0]] - messages[a[0]]);

    const siteTotal = Object.values(site).reduce((sum, value) => sum + value, 0);
    const messageTotal = Object.values(messages).reduce((sum, value) => sum + value, 0);
    const total = siteTotal + messageTotal;
    const max = Math.max(1, ...Object.values(site), ...Object.values(messages));
    const pct = value => (total ? Math.round((value / total) * 100) : 0);

    return (
        <div className="orders-card dash-card">
            <div className="dash-card-head">
                <div>
                    <h3>Откъде идват поръчките</h3>
                    <p className="dash-muted">{ordersWord(total)} · {periodText}</p>
                </div>
            </div>

            <div className="dash-ads">
                <span className="dash-ads-ic">{ICONS.ads}</span>
                <div>
                    <b>{site.meta ? `${ordersWord(site.meta)} от Meta реклама` : 'Няма поръчки от Meta реклама'}</b>
                    {site.meta > 0 && (
                        <span className="dash-ads-sub">
                            {money0(metaRevenue)} · {revenue ? Math.round((metaRevenue / revenue) * 100) : 0}% от оборота
                        </span>
                    )}
                </div>
            </div>

            <div className="dash-ch">
                <div className="dash-ch-group"><span>Сайт</span><span>{siteTotal} · {pct(siteTotal)}%</span></div>
                {siteRows.map(([key, name, isAds]) => (
                    <ChannelRow key={key} name={name} value={site[key]} total={total} max={max} isAds={isAds && key === 'meta'} />
                ))}

                <div className="dash-ch-group"><span>Съобщения и телефон</span><span>{messageTotal} · {pct(messageTotal)}%</span></div>
                {messageRows.length === 0 && <p className="dash-muted">Няма поръчки от съобщения за периода.</p>}
                {messageRows.map(([key, name]) => (
                    <ChannelRow key={key} name={name} value={messages[key]} total={total} max={max} />
                ))}
            </div>

            <p className="dash-muted dash-note">
                Реклама е поръчка, дошла през линк от Ads Manager с <span className="dash-nowrap">utm_medium=paid_social</span>.
                {!isMobile && ' Всичко останало от сайта е органично.'}
            </p>
        </div>
    );
}

function TopProducts({ products, periodText, isMobile }) {
    return (
        <div className="orders-card dash-card">
            <div className="dash-card-head">
                <div>
                    <h3>{isMobile ? 'Най-продавани' : 'Най-продавани продукти'}</h3>
                    <p className="dash-muted">{periodText} · по брой</p>
                </div>
                <Link to="/admin/products" className="dash-link">{isMobile ? 'Всички' : 'Всички продукти'}</Link>
            </div>

            {products.length === 0 ? (
                <p className="dash-muted">Няма продадени продукти за периода.</p>
            ) : (
                <table className="dash-table">
                    <thead>
                        <tr>
                            <th scope="col" style={{ width: '58%' }}>Продукт</th>
                            <th scope="col" className="dash-num" style={{ width: '16%' }}>{isMobile ? 'Бр.' : 'Бройки'}</th>
                            <th scope="col" className="dash-num" style={{ width: '26%' }}>Оборот</th>
                        </tr>
                    </thead>
                    <tbody>
                        {products.map(product => (
                            <tr key={`${product.code}-${product.name}`}>
                                <td>
                                    <span className="dash-block">{product.name}</span>
                                    {product.code && <span className="dash-code">{productCode(product.code)}</span>}
                                </td>
                                <td className="dash-num">{product.quantity}</td>
                                <td className="dash-num">{money0(product.revenue)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
}

function dueLabel(item, isMobile) {
    const { day, month } = parseKey(item.deadline);
    const date = `${String(day).padStart(2, '0')}.${String(month + 1).padStart(2, '0')}`;

    if (item.daysLeft < 0) {
        return {
            name: item.daysLeft === -1 ? 'Вчера' : `Преди ${-item.daysLeft} дни`,
            date: isMobile ? date : `${date} · просрочена`,
            cls: 'is-late',
        };
    }
    if (item.daysLeft === 0) return { name: 'Днес', date, cls: 'is-soon' };
    if (item.daysLeft === 1) return { name: 'Утре', date, cls: 'is-soon' };

    return { name: WEEKDAYS[weekday(item.deadline)], date, cls: item.daysLeft <= 3 ? 'is-soon' : '' };
}

function Deadlines({ items, isMobile }) {
    return (
        <div className="orders-card dash-card">
            <div className="dash-card-head">
                <div>
                    <h3>Предстоящи срокове</h3>
                    <p className="dash-muted">Следващите 7 дни · без изпратените</p>
                </div>
                <Link to="/admin/orders" className="dash-link">{isMobile ? 'Всички' : 'Всички поръчки'}</Link>
            </div>

            {items.length === 0 ? (
                <p className="dash-muted">Няма поръчки със срок през следващите 7 дни.</p>
            ) : (
                <div className="dash-dl">
                    <div className="dash-dl-head" aria-hidden="true"><span>Срок</span><span>Поръчка</span><span>Статус</span></div>
                    {items.map(item => {
                        const due = dueLabel(item, isMobile);
                        return (
                            <Link key={item.id} to={`/admin/orders/${item.id}`} className="dash-dl-row">
                                <span>
                                    <span className={`dash-day ${due.cls}`}>{due.name}</span>
                                    <span className="dash-code">{due.date}</span>
                                </span>
                                <span className="dash-dl-order">
                                    <span className="dash-no">{formatOrderNumber(item.number)}</span>
                                    <span className="dash-code">
                                        {isMobile ? item.summary : [item.customer, item.summary].filter(Boolean).join(' · ')}
                                    </span>
                                </span>
                                <span className={statusClass(item.status)}>{STATUS_LABELS[item.status]}</span>
                            </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export default function Dashboard() {
    const isMobile = useIsMobile();
    const [today] = useState(todayKey);
    const [range, setRange] = useState(() => ({ preset: 'month', ...presetRange('month', today) }));
    const [withPickup, setWithPickup] = useState(true);
    const [todayData, setTodayData] = useState(null);
    const [results, setResults] = useState(null);
    const [error, setError] = useState('');
    const [resultsError, setResultsError] = useState('');

    useEffect(() => {
        let cancelled = false;

        getDashboardToday()
            .then(data => !cancelled && setTodayData(data))
            .catch(err => !cancelled && setError(err.message));

        return () => {
            cancelled = true;
        };
    }, []);

    const compare = range.preset === 'year' ? 'year' : 'period';

    useEffect(() => {
        let cancelled = false;

        getDashboardResults({ from: range.from, to: range.to, withPickup, compare })
            .then(data => {
                if (cancelled) return;
                setResults(data);
                setResultsError('');
            })
            .catch(err => !cancelled && setResultsError(err.message));

        return () => {
            cancelled = true;
        };
    }, [range.from, range.to, withPickup, compare]);

    const { year, month, day } = parseKey(today);
    const dateLine = `${WEEKDAYS[weekday(today)]}, ${day} ${MONTHS[month]}${isMobile ? '' : ` ${year}`}`;
    const overdue = todayData?.dueSoon.overdue ?? 0;

    // Данните от сървъра може да са за предишния избор, докато новите се заредят.
    const shown = results
        && results.from === range.from
        && results.to === range.to
        && results.withPickup === withPickup
        && results.previous.compare === compare
        ? results
        : null;
    const stale = results && !shown;
    const data = shown ?? results;

    const sameYear = data && parseKey(data.from).year === year && parseKey(data.to).year === year;
    const periodText = data ? rangeText(data.from, data.to, { withYear: !sameYear }) : '';
    const prev = data?.previous;
    const vsText = prev
        ? prev.compare === 'year'
            ? `спрямо същия период на ${parseKey(prev.to).year}`
            : `спрямо ${rangeText(prev.from, prev.to, { withYear: parseKey(prev.to).year !== year })}`
        : '';

    const average = data?.orders ? data.revenue / data.orders : 0;
    const prevAverage = prev?.orders ? prev.revenue / prev.orders : 0;
    const all = data ? data.orders + data.cancelled : 0;

    const pickupNote = !data ? '' : data.pickup.orders === 0
        ? 'Няма поръчки за лично вземане за периода.'
        : `${withPickup ? 'Включени' : 'Без'}: ${ordersWord(data.pickup.orders)} за лично вземане (${money0(data.pickup.revenue)}).`;

    return (
        <div className="orders-page dash-page">
            <div>
                <h2>Табло</h2>
                <p className="orders-muted dash-dateline">
                    {dateLine}
                    {todayData && ` · ${todayData.newOrders.count} ${isMobile ? 'нови' : (todayData.newOrders.count === 1 ? 'нова поръчка' : 'нови поръчки')}`}
                    {overdue > 0 && ` · ${overdue} ${overdue === 1 ? 'просрочена' : 'просрочени'}`}
                </p>
            </div>

            {error && <p className="orders-message orders-message--error">{error}</p>}
            {!todayData && !error && <p className="orders-muted">Зареждане…</p>}
            {todayData && <Today data={todayData} today={today} isMobile={isMobile} />}

            <section className="dash-section dash-results" aria-labelledby="dash-results" aria-busy={Boolean(stale)}>
                <div className="dash-res-head">
                    <h2 id="dash-results" className="dash-sec-title">Резултати</h2>
                    <DateRangePicker value={range} today={today} onChange={setRange} />
                    <button
                        type="button"
                        role="switch"
                        aria-checked={withPickup}
                        className={`dash-switch ${withPickup ? 'is-on' : ''}`}
                        onClick={() => setWithPickup(!withPickup)}
                    >
                        <span className="dash-switch-track"><span className="dash-switch-dot" /></span>
                        С лично вземане
                    </button>
                </div>
                <p className="dash-muted dash-pickup-note" aria-live="polite">{pickupNote}</p>

                {resultsError && <p className="orders-message orders-message--error">{resultsError}</p>}
                {!data && !resultsError && <p className="orders-muted">Зареждане…</p>}

                {data && (
                    <div className={`dash-results-body ${stale ? 'is-stale' : ''}`}>
                        <div className="dash-kpis">
                            <Kpi
                                hero
                                label="Оборот"
                                value={money0(data.revenue)}
                                delta={percentDelta(data.revenue, prev.revenue)}
                                note={prev.revenue ? vsText : 'няма данни за сравнение'}
                            />
                            <Kpi
                                label="Поръчки"
                                value={data.orders}
                                delta={percentDelta(data.orders, prev.orders)}
                                note={!isMobile && prev.orders ? 'спрямо преди' : ''}
                            />
                            <Kpi
                                label={isMobile ? 'Средна' : 'Средна поръчка'}
                                value={money2(average)}
                                delta={percentDelta(average, prevAverage)}
                                note={!isMobile && prevAverage ? 'спрямо преди' : ''}
                            />
                            <Kpi
                                label="Отказани"
                                value={data.cancelled}
                                delta={countDelta(data.cancelled, prev.cancelled)}
                                note={isMobile ? '' : `· ${all ? Math.round((data.cancelled / all) * 100) : 0}% от всички поръчки`}
                            />
                        </div>

                        <div className="dash-row dash-row--chart">
                            <RevenueChart
                                key={`${data.from}-${data.to}-${data.withPickup}`}
                                series={data.series}
                                title={`${data.series.unit === 'month' ? 'Оборот по месеци' : 'Оборот по дни'} · ${periodText}`}
                                isMobile={isMobile}
                            />
                            <Channels channels={data.channels} revenue={data.revenue} periodText={periodText} isMobile={isMobile} />
                        </div>

                        <div className="dash-row">
                            <TopProducts products={data.topProducts} periodText={periodText} isMobile={isMobile} />
                            {todayData && <Deadlines items={todayData.upcoming} isMobile={isMobile} />}
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
