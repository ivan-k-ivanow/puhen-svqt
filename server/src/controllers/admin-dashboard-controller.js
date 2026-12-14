import { Router } from 'express';
import dashboardService, { DashboardRangeError } from '../services/dashboard-service.js';

const adminDashboardController = Router();

// „Днес“: какво чака действие сега.
adminDashboardController.get('/today', async (req, res) => {
    try {
        return res.json(await dashboardService.getToday());
    } catch (error) {
        console.error('Грешка при зареждането на таблото.', error);
        return res.status(500).json({ message: 'Грешка при зареждането на таблото.' });
    }
});

// Резултати за период: ?from=YYYY-MM-DD&to=YYYY-MM-DD&pickup=1|0&compare=period|year
adminDashboardController.get('/results', async (req, res) => {
    try {
        const results = await dashboardService.getResults({
            from: String(req.query.from ?? ''),
            to: String(req.query.to ?? ''),
            withPickup: req.query.pickup !== '0',
            compare: req.query.compare === 'year' ? 'year' : 'period',
        });

        return res.json(results);
    } catch (error) {
        if (error instanceof DashboardRangeError) {
            return res.status(400).json({ message: error.message });
        }

        console.error('Грешка при зареждането на резултатите.', error);
        return res.status(500).json({ message: 'Грешка при зареждането на резултатите.' });
    }
});

export default adminDashboardController;
