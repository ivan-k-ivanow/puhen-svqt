import { prisma, Prisma } from '../lib/prisma.js';

// Слайд без снимка: в JSON колоната се записва празна стойност.
const jsonOrNull = value => (value === null || value === undefined ? Prisma.DbNull : value);

async function getSettings() {
    return prisma.heroSettings.findUnique({ where: { id: 1 } });
}

async function getSlides() {
    return prisma.heroSlide.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });
}

// Записва текста и всички снимки наведнъж: махнатите се трият, останалите се подреждат.
async function saveHero(settings, slides) {
    const keepIds = slides.map(slide => slide.id);

    return prisma.$transaction([
        prisma.heroSettings.upsert({
            where: { id: 1 },
            update: settings,
            create: { id: 1, ...settings },
        }),
        prisma.heroSlide.deleteMany({ where: { id: { notIn: keepIds } } }),
        ...slides.map(({ id, desktop, mobile, ...rest }) => {
            const data = { ...rest, desktop: jsonOrNull(desktop), mobile: jsonOrNull(mobile) };
            return prisma.heroSlide.upsert({
                where: { id },
                update: data,
                create: { id, ...data },
            });
        }),
    ]);
}

export default {
    getSettings,
    getSlides,
    saveHero,
};
