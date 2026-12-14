import { useState } from 'react';
import { MONTHS, MONTHS_SHORT, capitalize, parseKey } from '../../../utils/dates';
import { money0, money2, ordersWord } from './format';

// Кръгли стъпки за оста: най-много 5 деления.
function axis(max) {
    const steps = [25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
    const step = steps.find(value => Math.ceil(max / value) <= 5) ?? Math.ceil(max / 5 / 100000) * 100000;

    return { step, top: Math.max(step, Math.ceil(max / step) * step) };
}

function pointLabels(unit, key, index, count, isMobile) {
    if (unit === 'month') {
        const { year, month } = parseKey(`${key}-01`);
        return {
            short: isMobile ? capitalize(MONTHS_SHORT[month])[0] : MONTHS_SHORT[month],
            long: `${capitalize(MONTHS[month])} ${year}`,
        };
    }

    const { day, month } = parseKey(key);
    const show = count <= 14 || index === 0 || day === 1 || day === 10 || day === 20;

    return { short: show ? String(day) : '', long: `${day} ${MONTHS[month]}` };
}

// Оборот по дни (или по месеци): стълбове, средна линия, подсказка при посочване и изглед като таблица.
export default function RevenueChart({ series, title, isMobile }) {
    const [hover, setHover] = useState(-1);
    const [asTable, setAsTable] = useState(false);

    const points = series.points;
    const count = points.length;
    const total = points.reduce((sum, point) => sum + point.revenue, 0);
    const maxValue = Math.max(1, ...points.map(point => point.revenue));
    const { step, top } = axis(maxValue);
    const average = count ? total / count : 0;
    const unitWord = series.unit === 'month' ? 'месец' : 'ден';

    const bars = points.map((point, index) => ({
        ...point,
        ...pointLabels(series.unit, point.key, index, count, isMobile),
        height: (point.revenue / top) * 100,
    }));

    const ticks = Array.from({ length: top / step + 1 }, (_, i) => ({
        pos: `${((i * step) / top) * 100}%`,
        label: money0(i * step),
    }));

    const active = hover >= 0 && hover < count ? bars[hover] : null;
    const tipLeft = active ? ((hover + 0.5) / count) * 100 : 0;
    const clamp = isMobile ? 20 : 8;

    return (
        <div className="orders-card dash-card">
            <div className="dash-card-head">
                <div>
                    <h3>{title}</h3>
                    <p className="dash-muted">{isMobile ? 'Докосни стълб за сумата' : 'Без отказаните поръчки'}</p>
                </div>
                <button type="button" className="dash-link" aria-pressed={asTable} onClick={() => { setAsTable(!asTable); setHover(-1); }}>
                    {asTable ? (isMobile ? 'Графика' : 'Покажи графика') : (isMobile ? 'Таблица' : 'Покажи като таблица')}
                </button>
            </div>

            {asTable ? (
                <div className="dash-tscroll">
                    <table className="dash-table">
                        <thead>
                            <tr>
                                <th scope="col">{series.unit === 'month' ? 'Месец' : 'Ден'}</th>
                                <th scope="col" className="dash-num">Поръчки</th>
                                <th scope="col" className="dash-num">Оборот</th>
                            </tr>
                        </thead>
                        <tbody>
                            {bars.map(bar => (
                                <tr key={bar.key}>
                                    <th scope="row">{bar.long}</th>
                                    <td className="dash-num">{bar.orders}</td>
                                    <td className="dash-num">{money2(bar.revenue)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div>
                    <div className="dash-plot">
                        <div className="dash-yax" aria-hidden="true">
                            {ticks.map(tick => <span key={tick.pos} style={{ bottom: tick.pos }}>{tick.label}</span>)}
                        </div>
                        <div className="dash-area" onMouseLeave={() => setHover(-1)}>
                            {ticks.map(tick => <span key={tick.pos} className="dash-grid-l" style={{ bottom: tick.pos }} />)}

                            <div className="dash-bars" role="group" aria-label={`Оборот: ${title}. Най-много: ${money0(maxValue)}.`}>
                                {bars.map((bar, index) => (
                                    <button
                                        key={bar.key}
                                        type="button"
                                        className={`dash-band ${hover === index ? 'is-hot' : ''}`}
                                        aria-label={`${bar.long}: ${money2(bar.revenue)}, ${ordersWord(bar.orders)}`}
                                        onClick={() => setHover(index)}
                                        onMouseEnter={() => setHover(index)}
                                        onFocus={() => setHover(index)}
                                        onBlur={() => setHover(-1)}
                                    >
                                        {bar.revenue > 0 && <span className="dash-bar" style={{ height: `${bar.height}%` }} />}
                                    </button>
                                ))}
                            </div>

                            {total > 0 && (
                                <div className="dash-avg" style={{ bottom: `${(average / top) * 100}%` }}>
                                    <span>Средно на {unitWord} {money0(average)}</span>
                                </div>
                            )}

                            {active && (
                                <div
                                    className={`dash-tip ${active.height > 60 ? 'is-below' : ''}`}
                                    style={{
                                        left: `${Math.min(100 - clamp, Math.max(clamp, tipLeft))}%`,
                                        top: `${100 - active.height}%`,
                                    }}
                                >
                                    <b>{money2(active.revenue)}</b>
                                    {active.long}<span> · {ordersWord(active.orders)}</span>
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="dash-xax" aria-hidden="true">
                        {bars.map(bar => <span key={bar.key}>{bar.short}</span>)}
                    </div>
                </div>
            )}
        </div>
    );
}
