// Правила и помощни функции за количката.

// Различни продукти (редове) в една поръчка – като на сървъра.
export const MAX_CART_ITEMS = 20;
// Сървърът приема до 40 снимки в една поръчка.
export const MAX_CART_PHOTOS = 40;
export const MAX_QUANTITY = 500;

export function cartCount(items) {
    return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function cartTotal(items) {
    const total = items.reduce((sum, item) => sum + item.quantity * (Number(item.price) || 0), 0);
    return Math.round(total * 100) / 100;
}

export function cartPhotoCount(items) {
    return items.reduce(
        (sum, item) => sum + item.personalization.reduce((count, entry) => count + (entry.photos?.length ?? 0), 0),
        0
    );
}

// „1 продукт“, „3 продукта“.
export function productsLabel(count) {
    return `${count} ${count === 1 ? 'продукт' : 'продукта'}`;
}

export function clampQuantity(value) {
    const number = Math.floor(Number(value));

    if (!Number.isFinite(number) || number < 1) {
        return 1;
    }

    return Math.min(number, MAX_QUANTITY);
}

// Цената, името и снимката идват от каталога (базата), ако продуктът е там.
// Продукт, който вече го няма в каталога, се маркира като неналичен.
export function withCatalogData(items, products) {
    if (!products || products.length === 0) {
        return items;
    }

    const byId = new Map(products.map(product => [product.id, product]));

    return items.map(item => {
        const product = byId.get(item.productId);

        if (!product) {
            return { ...item, unavailable: true };
        }

        return {
            ...item,
            name: product.name,
            slug: product.slug,
            price: Number(product.price) || 0,
            image: product.images?.[0]?.url ?? item.image,
        };
    });
}
