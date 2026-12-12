import { Router } from 'express';
import { ZodError } from 'zod';
import orderService, { OrderNotArchivedError, OrderValidationError, EcontError } from '../services/order-service.js';
import econtService from '../services/econt-service.js';
import {
    createOrderSchema,
    updateOrderSchema,
    updateOrderStatusSchema,
    updateOrderPaidSchema,
    shipmentSchema,
} from '../schemas/order-schema.js';

const adminOrdersController = Router();

// Връща първото съобщение от валидацията, за да го покажем във формата.
function sendError(res, error, fallbackMessage) {
    if (error instanceof ZodError) {
        return res.status(400).json({
            message: error.issues[0]?.message || 'Невалидни данни.',
        });
    }

    if (error instanceof OrderValidationError) {
        return res.status(400).json({ message: error.message });
    }

    // Грешката от Еконт се показва както е – напр. „Невалиден телефон на получателя“.
    if (error instanceof EcontError) {
        return res.status(502).json({ message: `Еконт: ${error.message}`, econt: true });
    }

    console.error(fallbackMessage, error);

    return res.status(500).json({ message: fallbackMessage });
}

adminOrdersController.get('/', async (req, res) => {
    try {
        const orders = await orderService.getAllOrders();

        return res.json(orders);
    } catch (error) {
        return sendError(res, error, 'Грешка при зареждането на поръчките.');
    }
});

// Само броят нови поръчки – за брояча в менюто, без да тегли всички поръчки.
adminOrdersController.get('/counts', async (req, res) => {
    try {
        const newOrders = await orderService.countNewOrders();

        return res.json({ new: newOrders });
    } catch (error) {
        return sendError(res, error, 'Грешка при броенето на поръчките.');
    }
});

// За страница „Изработка“ – потвърдените поръчки, които още не са изпратени.
adminOrdersController.get('/production', async (req, res) => {
    try {
        const orders = await orderService.getProductionOrders();

        return res.json(orders);
    } catch (error) {
        return sendError(res, error, 'Грешка при зареждането на изработката.');
    }
});

// За прозореца за товарителница: тестов или реален Еконт и споразуменията за наложен платеж.
adminOrdersController.get('/econt-settings', async (req, res) => {
    try {
        return res.json(await econtService.getSettings());
    } catch (error) {
        return sendError(res, error, 'Грешка при зареждането на настройките за Еконт.');
    }
});

adminOrdersController.get('/:id', async (req, res) => {
    try {
        const order = await orderService.getOrderById(req.params.id);

        if (!order) {
            return res.status(404).json({ message: 'Поръчката не е намерена.' });
        }

        return res.json(order);
    } catch (error) {
        return sendError(res, error, 'Грешка при зареждането на поръчката.');
    }
});

adminOrdersController.post('/', async (req, res) => {
    try {
        const data = createOrderSchema.parse(req.body);
        const order = await orderService.createOrder(data);

        return res.status(201).json(order);
    } catch (error) {
        return sendError(res, error, 'Грешка при създаването на поръчката.');
    }
});

adminOrdersController.put('/:id', async (req, res) => {
    try {
        const data = updateOrderSchema.parse(req.body);
        const order = await orderService.updateOrder(req.params.id, data);

        if (!order) {
            return res.status(404).json({ message: 'Поръчката не е намерена.' });
        }

        return res.json(order);
    } catch (error) {
        return sendError(res, error, 'Грешка при редактирането на поръчката.');
    }
});

adminOrdersController.patch('/:id/status', async (req, res) => {
    try {
        const data = updateOrderStatusSchema.parse(req.body);
        const order = await orderService.updateOrderStatus(req.params.id, data);

        if (!order) {
            return res.status(404).json({ message: 'Поръчката не е намерена.' });
        }

        return res.json(order);
    } catch (error) {
        return sendError(res, error, 'Грешка при смяната на статуса.');
    }
});

adminOrdersController.patch('/:id/paid', async (req, res) => {
    try {
        const { isPaid } = updateOrderPaidSchema.parse(req.body);
        const order = await orderService.updateOrderPaid(req.params.id, isPaid);

        if (!order) {
            return res.status(404).json({ message: 'Поръчката не е намерена.' });
        }

        return res.json(order);
    } catch (error) {
        return sendError(res, error, 'Грешка при запазването на плащането.');
    }
});

// ---------- Товарителница в Еконт ----------

// Само цената – нищо не се създава.
adminOrdersController.post('/:id/shipment/calculate', async (req, res) => {
    try {
        const options = shipmentSchema.parse(req.body);
        const result = await orderService.calculateShipment(req.params.id, options);

        if (!result) {
            return res.status(404).json({ message: 'Поръчката не е намерена.' });
        }

        return res.json(result);
    } catch (error) {
        return sendError(res, error, 'Грешка при изчисляването на доставката.');
    }
});

adminOrdersController.post('/:id/shipment', async (req, res) => {
    try {
        const options = shipmentSchema.parse(req.body);
        const order = await orderService.createShipment(req.params.id, options);

        if (!order) {
            return res.status(404).json({ message: 'Поръчката не е намерена.' });
        }

        return res.status(201).json(order);
    } catch (error) {
        return sendError(res, error, 'Грешка при създаването на товарителницата.');
    }
});

// ?force=1 – маха я само от сайта, когато в Еконт вече я няма.
adminOrdersController.delete('/:id/shipment', async (req, res) => {
    try {
        const order = await orderService.cancelShipment(req.params.id, { force: req.query.force === '1' });

        if (!order) {
            return res.status(404).json({ message: 'Поръчката не е намерена.' });
        }

        return res.json(order);
    } catch (error) {
        return sendError(res, error, 'Грешка при анулирането на товарителницата.');
    }
});

// „Изтрий“ в таблицата – архивира поръчката (може да се върне).
adminOrdersController.post('/:id/archive', async (req, res) => {
    try {
        const order = await orderService.archiveOrder(req.params.id, req.user?.email);

        if (!order) {
            return res.status(404).json({ message: 'Поръчката не е намерена.' });
        }

        return res.json(order);
    } catch (error) {
        return sendError(res, error, 'Грешка при архивирането на поръчката.');
    }
});

adminOrdersController.post('/:id/restore', async (req, res) => {
    try {
        const order = await orderService.restoreOrder(req.params.id, req.user?.email);

        if (!order) {
            return res.status(404).json({ message: 'Поръчката не е намерена.' });
        }

        return res.json(order);
    } catch (error) {
        return sendError(res, error, 'Грешка при възстановяването на поръчката.');
    }
});

// Окончателно изтриване – само на архивирана поръчка.
adminOrdersController.delete('/:id', async (req, res) => {
    try {
        await orderService.deleteOrder(req.params.id);

        return res.status(204).end();
    } catch (error) {
        if (error instanceof OrderNotArchivedError) {
            return res.status(400).json({ message: error.message });
        }

        return sendError(res, error, 'Грешка при изтриването на поръчката.');
    }
});

export default adminOrdersController;
