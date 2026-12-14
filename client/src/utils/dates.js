// Дати като 'YYYY-MM-DD' по българско време – същото броене като в таблото на сървъра.

const DAY_MS = 86400000;
const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Sofia',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

export const MONTHS = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
export const MONTHS_SHORT = ['яну', 'фев', 'мар', 'апр', 'май', 'юни', 'юли', 'авг', 'сеп', 'окт', 'ное', 'дек'];
export const WEEKDAYS = ['Неделя', 'Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък', 'Събота'];
export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];

export function todayKey() {
    return DAY_FORMAT.format(new Date());
}

export function dayKeyOf(date) {
    return DAY_FORMAT.format(new Date(date));
}

export function parseKey(key) {
    const [year, month, day] = key.split('-').map(Number);
    return { year, month: month - 1, day };
}

function toUtc(key) {
    const { year, month, day } = parseKey(key);
    return Date.UTC(year, month, day);
}

export function makeKey(year, month, day) {
    return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

export function addDays(key, days) {
    return new Date(toUtc(key) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from, to) {
    return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function weekday(key) {
    return new Date(toUtc(key)).getUTCDay();
}

export function capitalize(text) {
    return text ? text[0].toUpperCase() + text.slice(1) : text;
}

// „14 декември 2026“, „1–14 декември 2026“, „14 ное – 13 дек 2026“
export function rangeText(from, to, { withYear = true } = {}) {
    const a = parseKey(from);
    const b = parseKey(to);
    const year = withYear ? ` ${b.year}` : '';

    if (from === to) return `${a.day} ${MONTHS[a.month]}${year}`;
    if (a.year !== b.year) {
        return `${a.day} ${MONTHS_SHORT[a.month]} ${a.year} – ${b.day} ${MONTHS_SHORT[b.month]} ${b.year}`;
    }
    if (a.month === b.month) return `${a.day}–${b.day} ${MONTHS[b.month]}${year}`;

    return `${a.day} ${MONTHS_SHORT[a.month]} – ${b.day} ${MONTHS_SHORT[b.month]}${year}`;
}

// Бърз избор на период спрямо днешния ден.
export const PRESETS = [
    { key: 'today', label: 'Днес' },
    { key: 'yesterday', label: 'Вчера' },
    { key: 'last7', label: 'Последните 7 дни' },
    { key: 'last30', label: 'Последните 30 дни' },
    { key: 'month', label: 'Този месец' },
    { key: 'lastMonth', label: 'Миналия месец' },
    { key: 'year', label: 'Тази година' },
];

export function presetRange(key, today = todayKey()) {
    const { year, month } = parseKey(today);

    switch (key) {
        case 'today':
            return { from: today, to: today };
        case 'yesterday': {
            const day = addDays(today, -1);
            return { from: day, to: day };
        }
        case 'last7':
            return { from: addDays(today, -6), to: today };
        case 'last30':
            return { from: addDays(today, -29), to: today };
        case 'month':
            return { from: makeKey(year, month, 1), to: today };
        case 'lastMonth':
            return { from: makeKey(year, month - 1, 1), to: makeKey(year, month, 0) };
        case 'year':
            return { from: makeKey(year, 0, 1), to: today };
        default:
            return null;
    }
}
