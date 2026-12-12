import { Router } from 'express';
import econtService, { EcontError } from '../services/econt-service.js';
import { rateLimit } from '../middlewares/rate-limit-middleware.js';

// Списъците на Еконт за чекаута: градове и офиси.
const econtController = Router();

const limitLookups = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    message: 'Твърде много заявки. Опитайте отново след малко.',
});

function sendError(res, error) {
    if (error instanceof EcontError) {
        return res.status(503).json({ message: 'Списъкът на Еконт не се зареди. Опитайте отново след малко.' });
    }

    console.error('Econt lookup error:', error);
    return res.status(500).json({ message: 'Грешка при зареждането от Еконт.' });
}

// ?q=соф – градове, които започват така. ?offices=1 – само градове с офис на Еконт.
econtController.get('/cities', limitLookups, async (req, res) => {
    try {
        const cities = await econtService.searchCities(String(req.query.q ?? '').slice(0, 60), {
            onlyWithOffices: req.query.offices === '1',
        });

        return res.json({ cities });
    } catch (error) {
        return sendError(res, error);
    }
});

econtController.get('/cities/:id/offices', limitLookups, async (req, res) => {
    try {
        const offices = await econtService.getOfficesInCity(Number(req.params.id));

        return res.json({ offices });
    } catch (error) {
        return sendError(res, error);
    }
});

export default econtController;
