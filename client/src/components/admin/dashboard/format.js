// Числа за таблото: „1 234 €“, „186,50 €“, „3 поръчки“.

const thousands = value => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

export function money0(value) {
    return `${thousands(Math.round(Number(value) || 0))}\u00a0€`;
}

export function money2(value) {
    const [whole, cents] = (Number(value) || 0).toFixed(2).split('.');
    return `${thousands(whole)},${cents}\u00a0€`;
}

export function ordersWord(count) {
    return `${count} ${count === 1 ? 'поръчка' : 'поръчки'}`;
}

// Промяна в % спрямо предишния период.
export function percentDelta(current, previous, upIsGood = true) {
    if (!previous) return { cls: 'flat', text: '—' };

    const pct = Math.round(((current - previous) / previous) * 100);
    if (pct === 0) return { cls: 'flat', text: '0%' };

    const up = pct > 0;
    return {
        cls: up === upIsGood ? 'good' : 'bad',
        text: `${up ? '▲ +' : '▼ −'}${Math.abs(pct)}%`,
    };
}

// Промяна в брой – за отказаните (повече е лошо).
export function countDelta(current, previous) {
    if (current === previous) return { cls: 'flat', text: 'Колкото преди' };

    const diff = current - previous;
    return diff > 0
        ? { cls: 'bad', text: `▲ ${diff} повече` }
        : { cls: 'good', text: `▼ ${-diff} по-малко` };
}
