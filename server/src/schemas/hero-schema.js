import * as zod from 'zod';

// Колко дълъг може да е текстът, за да не стига до продукта на снимката.
export const HERO_LIMITS = { title: 40, script: 30, lead: 120, button: 24 };
export const HERO_POSITIONS = ['TOP', 'CENTER', 'BOTTOM'];
export const HERO_SHADES = ['NORMAL', 'STRONG'];
export const HERO_MAX_SLIDES = 8;

const text = (max, label, required = false) => {
    const base = zod.string().trim().max(max, `${label}: най-много ${max} знака.`);
    return required ? base.min(1, `${label}: полето е задължително.`) : base;
};

// Ключът на ново качена снимка: името на полето с файла във формата.
const fileKey = zod.string().regex(/^[a-z0-9-]{1,60}$/).optional().nullable();

const slideSchema = zod.object({
    // Съществуващ слайд – неговото id; нов – „new-…“ от формата.
    id: zod.string().min(1).max(60),
    alt: zod.string().trim().max(150, 'Описанието на снимката: най-много 150 знака.').default(''),
    visible: zod.boolean(),
    posDesktop: zod.enum(HERO_POSITIONS),
    posMobile: zod.enum(HERO_POSITIONS),
    shade: zod.enum(HERO_SHADES),
    desktopFile: fileKey,
    mobileFile: fileKey,
});

export const heroSchema = zod.object({
    title: text(HERO_LIMITS.title, 'Заглавие', true),
    script: text(HERO_LIMITS.script, 'Ръкописен ред'),
    lead: text(HERO_LIMITS.lead, 'Описание'),
    button: text(HERO_LIMITS.button, 'Текст на бутона', true),
    slides: zod.array(slideSchema).max(HERO_MAX_SLIDES, `Най-много ${HERO_MAX_SLIDES} снимки.`),
});
