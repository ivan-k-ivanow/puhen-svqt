// Текстът и снимката, които се показват, ако hero още не е зареден от сървъра или няма снимки.
export const DEFAULT_HERO = {
    title: 'Персонализирани подаръци,',
    script: 'създадени да се помнят',
    lead: 'Букети, кутии и подаръци, изработени на ръка специално за хората, които обичате.',
    button: 'Открий своя подарък',
    seconds: 6,
};

export const FALLBACK_SLIDE = {
    id: 'fallback',
    alt: 'Персонализирани подаръци от Пухен Свят',
    desktop: { url: '/images/new-website-header.png' },
    mobile: { url: '/images/header-image-mobile.png' },
    posDesktop: 'CENTER',
    posMobile: 'BOTTOM',
    shade: 'NORMAL',
};

// Колко дълъг може да е текстът (същото като на сървъра).
export const HERO_LIMITS = { title: 40, script: 30, lead: 120, button: 24 };

export const HERO_POSITIONS = {
    TOP: '50% 0%',
    CENTER: '50% 50%',
    BOTTOM: '50% 100%',
};

// srcset от размерите, които сървърът е направил.
export function srcSetOf(image) {
    return image?.sources?.length ? image.sources.map(s => `${s.url} ${s.width}w`).join(', ') : undefined;
}

// Един адрес: локалния файл (преди запазване), готовия адрес или най-големия размер до maxWidth.
export function srcOf(image, maxWidth) {
    if (!image) return undefined;
    if (image.localUrl) return image.localUrl;
    if (image.url) return image.url;
    if (!image.sources?.length) return undefined;

    const fitting = image.sources.filter(s => s.width <= maxWidth);
    return (fitting[fitting.length - 1] ?? image.sources[0]).url;
}
