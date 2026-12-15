import { Router } from 'express';
import heroService from '../services/hero-service.js';

const heroController = Router();

// Hero на началната страница: текст и включените снимки.
heroController.get('/', async (req, res) => {
    try {
        const hero = await heroService.getPublicHero();

        // Браузърът пита всеки път (ETag) – промените от админа се виждат веднага.
        res.set('Cache-Control', 'no-cache');
        return res.json(hero);
    } catch (error) {
        console.error('Грешка при зареждането на hero.', error);
        return res.status(500).json({ message: 'Грешка при зареждането на началната страница.' });
    }
});

export default heroController;
