import { Router } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import heroService, { HeroValidationError, HeroImageError } from '../services/hero-service.js';
import { heroSchema, HERO_MAX_SLIDES } from '../schemas/hero-schema.js';

const adminHeroController = Router();

const MAX_MB = 15;

// Снимките от телефона са големи – до 15 MB, по две за всеки слайд.
const uploadImages = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_MB * 1024 * 1024, files: HERO_MAX_SLIDES * 2 },
    fileFilter: (req, file, callback) => {
        if (file.mimetype.startsWith('image/')) {
            callback(null, true);
        } else {
            callback(new HeroValidationError('Може да качвате само снимки.'));
        }
    },
});

function handleUpload(req, res, next) {
    uploadImages.any()(req, res, (error) => {
        if (!error) {
            return next();
        }

        const message = error.code === 'LIMIT_FILE_SIZE'
            ? `Снимката е твърде голяма (до ${MAX_MB} MB).`
            : error.code === 'LIMIT_FILE_COUNT'
                ? 'Твърде много снимки наведнъж.'
                : error.message || 'Грешка при качването на снимките.';

        return res.status(400).json({ message });
    });
}

adminHeroController.get('/', async (req, res) => {
    try {
        return res.json(await heroService.getAdminHero());
    } catch (error) {
        console.error('Грешка при зареждането на hero.', error);
        return res.status(500).json({ message: 'Грешка при зареждането на началната страница.' });
    }
});

// Записва текста и снимките. Полето „data“ е JSON, файловете са с имената от него.
adminHeroController.put('/', handleUpload, async (req, res) => {
    try {
        let body;

        try {
            body = JSON.parse(req.body.data ?? '{}');
        } catch {
            return res.status(400).json({ message: 'Невалидни данни.' });
        }

        const data = heroSchema.parse(body);
        const hero = await heroService.saveHero(data, req.files ?? []);

        return res.json(hero);
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ message: error.issues[0]?.message || 'Невалидни данни.' });
        }
        if (error instanceof HeroValidationError || error instanceof HeroImageError) {
            return res.status(400).json({ message: error.message });
        }

        console.error('Грешка при запазването на hero.', error);
        return res.status(500).json({ message: 'Грешка при запазването. Опитайте отново.' });
    }
});

export default adminHeroController;
