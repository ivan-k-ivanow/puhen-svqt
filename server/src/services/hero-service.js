import { randomUUID } from 'node:crypto';
import heroRepository from '../repositories/hero-repository.js';
import heroImageService, { HeroImageError } from './hero-image-service.js';

// Снимките се сменят през толкова секунди.
export const HERO_SECONDS = 6;

const DEFAULT_SETTINGS = {
    title: 'Персонализирани подаръци,',
    script: 'създадени да се помнят',
    lead: 'Букети, кутии и подаръци, изработени на ръка специално за хората, които обичате.',
    button: 'Открий своя подарък',
};

export class HeroValidationError extends Error {}

// Без пътищата в хранилището – те трябват само на сървъра.
function publicImage(image) {
    if (!image) return null;
    return {
        width: image.width,
        height: image.height,
        sources: (image.sources ?? []).map(({ width, url }) => ({ width, url })),
    };
}

function toSlide(slide) {
    return {
        id: slide.id,
        alt: slide.alt,
        visible: slide.visible,
        desktop: publicImage(slide.desktop),
        mobile: publicImage(slide.mobile),
        posDesktop: slide.posDesktop,
        posMobile: slide.posMobile,
        shade: slide.shade,
    };
}

function toSettings(settings) {
    const s = settings ?? DEFAULT_SETTINGS;
    return { title: s.title, script: s.script, lead: s.lead, button: s.button };
}

// За сайта: само включените снимки, които имат и двата размера.
async function getPublicHero() {
    const [settings, slides] = await Promise.all([heroRepository.getSettings(), heroRepository.getSlides()]);

    return {
        ...toSettings(settings),
        seconds: HERO_SECONDS,
        slides: slides
            .filter(slide => slide.visible && slide.desktop && slide.mobile)
            .map(toSlide)
            .map(({ visible, ...slide }) => slide),
    };
}

async function getAdminHero() {
    const [settings, slides] = await Promise.all([heroRepository.getSettings(), heroRepository.getSlides()]);

    return {
        ...toSettings(settings),
        seconds: HERO_SECONDS,
        slides: slides.map(toSlide),
    };
}

// data – проверените полета от формата; files – качените файлове (multer).
async function saveHero(data, files) {
    const existing = new Map((await heroRepository.getSlides()).map(slide => [slide.id, slide]));
    const fileByKey = new Map(files.map(file => [file.fieldname, file]));

    // Първо проверяваме всичко, за да не качваме снимки напразно.
    const plan = data.slides.map((slide, position) => {
        const old = existing.get(slide.id);

        if (!old && !slide.id.startsWith('new-')) {
            throw new HeroValidationError('Една от снимките вече е изтрита. Презаредете страницата.');
        }

        const desktopFile = slide.desktopFile ? fileByKey.get(slide.desktopFile) : null;
        const mobileFile = slide.mobileFile ? fileByKey.get(slide.mobileFile) : null;

        if ((slide.desktopFile && !desktopFile) || (slide.mobileFile && !mobileFile)) {
            throw new HeroValidationError('Една от снимките не се качи. Опитайте отново.');
        }

        const hasDesktop = Boolean(desktopFile || old?.desktop);
        const hasMobile = Boolean(mobileFile || old?.mobile);

        if (slide.visible && (!hasDesktop || !hasMobile)) {
            throw new HeroValidationError('За да се показва, всяка снимка трябва да е качена и за компютър, и за телефон.');
        }

        return { slide, old, position, desktopFile, mobileFile, id: old ? old.id : randomUUID() };
    });

    const uploaded = [];
    const toRemove = [];

    try {
        const rows = [];

        for (const item of plan) {
            const { slide, old } = item;
            let desktop = old?.desktop ?? null;
            let mobile = old?.mobile ?? null;

            if (item.desktopFile) {
                desktop = await heroImageService.uploadHeroImage(item.desktopFile, 'desktop', item.id);
                uploaded.push(...heroImageService.imagePaths(desktop));
                toRemove.push(...heroImageService.imagePaths(old?.desktop));
            }
            if (item.mobileFile) {
                mobile = await heroImageService.uploadHeroImage(item.mobileFile, 'mobile', item.id);
                uploaded.push(...heroImageService.imagePaths(mobile));
                toRemove.push(...heroImageService.imagePaths(old?.mobile));
            }

            rows.push({
                id: item.id,
                position: item.position,
                visible: slide.visible,
                alt: slide.alt,
                desktop,
                mobile,
                posDesktop: slide.posDesktop,
                posMobile: slide.posMobile,
                shade: slide.shade,
            });
        }

        // Махнатите снимки – и файловете им.
        const keep = new Set(rows.map(row => row.id));
        for (const old of existing.values()) {
            if (!keep.has(old.id)) toRemove.push(...heroImageService.imagePaths(old.desktop, old.mobile));
        }

        const { title, script, lead, button } = data;
        await heroRepository.saveHero({ title, script, lead, button }, rows);
    } catch (error) {
        await heroImageService.removeHeroImages(uploaded);
        throw error;
    }

    await heroImageService.removeHeroImages(toRemove);

    return getAdminHero();
}

export { HeroImageError };

export default {
    getPublicHero,
    getAdminHero,
    saveHero,
};
