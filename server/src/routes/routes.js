import { Router } from 'express';
import adminAuthController from '../controllers/admin-auth-controller.js';
import adminProductsController from '../controllers/admin-products-controller.js';
import productController from '../controllers/product-controller.js';
import { isAdmin } from '../middlewares/auth-middleware.js';
import categoryController from '../controllers/category-controller.js';
import adminOrdersController from '../controllers/admin-orders-controller.js';
import orderController from '../controllers/order-controller.js';
import econtController from '../controllers/econt-controller.js';
import adminDashboardController from '../controllers/admin-dashboard-controller.js';
import heroController from '../controllers/hero-controller.js';
import adminHeroController from '../controllers/admin-hero-controller.js';

const routes = Router();

// general routes
routes.use('/api/products', productController);
routes.use('/api/auth', adminAuthController);
routes.use('/api/orders', orderController);
routes.use('/api/econt', econtController);
routes.use('/api/hero', heroController);

// admin routes
routes.use('/api/admin/products', isAdmin, adminProductsController);
routes.use('/api/admin/categories', isAdmin, categoryController);
routes.use('/api/admin/orders', isAdmin, adminOrdersController);
routes.use('/api/admin/dashboard', isAdmin, adminDashboardController);
routes.use('/api/admin/hero', isAdmin, adminHeroController);


export default routes;