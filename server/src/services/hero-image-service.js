import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import supabase from '../lib/supabase.js';

// Всяка снимка се пази в няколко ширини като WebP – сайтът тегли най-подходящата за екрана.
const WIDTHS = {
    desktop: [1920, 1440, 960],
    mobile: [1080, 720],
};

export class HeroImageError extends Error {}

function getBucket() {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET;

    if (!bucket) {
        throw new Error('SUPABASE_STORAGE_BUCKET is not defined.');
    }

    return bucket;
}

async function readSize(buffer) {
    try {
        const meta = await sharp(buffer).metadata();
        // Снимките от телефона често са завъртяни само с EXIF.
        const turned = (meta.orientation ?? 1) >= 5;
        return {
            width: turned ? meta.height : meta.width,
            height: turned ? meta.width : meta.height,
        };
    } catch {
        throw new HeroImageError('Снимката не може да се отвори. Качете JPG, PNG или WebP.');
    }
}

// Обработва и качва една снимка. kind: 'desktop' | 'mobile'.
async function uploadHeroImage(file, kind, slideId) {
    const { width, height } = await readSize(file.buffer);

    if (kind === 'desktop' && width <= height) {
        throw new HeroImageError('Снимката за компютър трябва да е хоризонтална.');
    }
    if (kind === 'mobile' && width >= height) {
        throw new HeroImageError('Снимката за телефон трябва да е вертикална.');
    }

    // Само ширини до истинската големина на снимката (без уголемяване),
    // плюс самата ширина, ако е между два от размерите (напр. 1600).
    const widths = WIDTHS[kind].filter(w => w <= width);
    if (width < Math.max(...WIDTHS[kind]) && !widths.includes(width)) widths.push(width);

    const bucket = getBucket();
    const batch = randomUUID();
    const sources = [];

    try {
        for (const target of widths) {
            const { data, info } = await sharp(file.buffer)
                .rotate()
                .resize({ width: target, withoutEnlargement: true })
                .webp({ quality: 80 })
                .toBuffer({ resolveWithObject: true });

            const path = `hero/${slideId}/${batch}-${info.width}.webp`;
            const { error } = await supabase.storage.from(bucket).upload(path, data, {
                contentType: 'image/webp',
                cacheControl: '31536000',
                upsert: false,
            });

            if (error) {
                throw new Error(`Failed to upload hero image: ${error.message}`);
            }

            const { data: link } = supabase.storage.from(bucket).getPublicUrl(path);
            sources.push({ width: info.width, url: link.publicUrl, path });
        }
    } catch (error) {
        await removeHeroImages(sources.map(source => source.path));
        throw error;
    }

    sources.sort((a, b) => a.width - b.width);
    return { width, height, sources };
}

// Пътищата на всички размери на снимките.
function imagePaths(...images) {
    return images
        .filter(Boolean)
        .flatMap(image => (image.sources ?? []).map(source => source.path))
        .filter(Boolean);
}

async function removeHeroImages(paths) {
    if (paths.length === 0) return;

    const { error } = await supabase.storage.from(getBucket()).remove(paths);

    if (error) {
        // Не спира запазването – остават само излишни файлове в хранилището.
        console.error('Неуспешно изтриване на стари снимки за hero.', error.message);
    }
}

export default {
    uploadHeroImage,
    removeHeroImages,
    imagePaths,
};
