import { prisma } from '../lib/prisma.js';

// Активните поръчки за „Днес“: нови, потвърдени, готови, с товарителница и изпратени.
async function getOpenOrders() {
    return prisma.order.findMany({
        where: {
            archivedAt: null,
            status: { in: ['NEW', 'CONFIRMED', 'READY', 'LABEL_CREATED', 'SHIPPED'] },
        },
        select: {
            id: true,
            number: true,
            status: true,
            courier: true,
            paymentMethod: true,
            isPaid: true,
            deadline: true,
            total: true,
            customerName: true,
            createdAt: true,
            items: {
                select: { name: true, quantity: true, productId: true },
            },
        },
    });
}

// Поръчките, създадени между двата момента – за резултатите по период.
async function getOrdersCreatedBetween(from, to) {
    return prisma.order.findMany({
        where: {
            archivedAt: null,
            createdAt: { gte: from, lt: to },
        },
        select: {
            id: true,
            status: true,
            channel: true,
            courier: true,
            total: true,
            attribution: true,
            createdAt: true,
            items: {
                select: {
                    name: true,
                    quantity: true,
                    unitPrice: true,
                    productId: true,
                    product: { select: { name: true, code: true } },
                },
            },
        },
    });
}

export default {
    getOpenOrders,
    getOrdersCreatedBetween,
};
