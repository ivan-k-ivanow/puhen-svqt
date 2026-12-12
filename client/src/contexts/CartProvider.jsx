import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CartContext from './CartContext';
import { deletePhotos, loadCart, photoIdsOf, saveCart, savePhotos } from '../utils/cart-storage';
import {
    MAX_CART_ITEMS,
    MAX_CART_PHOTOS,
    cartCount,
    cartPhotoCount,
    cartTotal,
    clampQuantity,
} from '../utils/cart';

const CHANNEL_NAME = 'puhen-svqt-cart';

function newId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }

    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function sameTexts(a, b) {
    const pick = entries => JSON.stringify(entries.map(entry => [entry.fieldId, entry.value]));
    return pick(a) === pick(b);
}

function warn(error) {
    console.warn('Количката не се запази в браузъра:', error);
}

const CartProvider = ({ children }) => {
    const [items, setItems] = useState([]);
    const [photos, setPhotos] = useState(() => new Map());
    const [isReady, setIsReady] = useState(false);

    // Най-новото съдържание – за действия, извикани веднага едно след друго.
    const itemsRef = useRef(items);
    const channelRef = useRef(null);

    useEffect(() => {
        let active = true;

        const reload = () => loadCart()
            .then((stored) => {
                if (!active) return;
                itemsRef.current = stored.items;
                setItems(stored.items);
                setPhotos(stored.photos);
            })
            .catch(warn)
            .finally(() => {
                if (active) setIsReady(true);
            });

        reload();

        // Друг раздел промени количката – зареждаме я наново.
        const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

        if (channel) {
            channel.onmessage = reload;
            channelRef.current = channel;
        }

        return () => {
            active = false;
            channel?.close();
            channelRef.current = null;
        };
    }, []);

    const commit = useCallback(async (next) => {
        itemsRef.current = next;
        setItems(next);

        try {
            await saveCart(next);
            channelRef.current?.postMessage('changed');
        } catch (error) {
            warn(error);
        }
    }, []);

    // Добавя продукт с попълнената персонализация.
    // Връща { ok: true } или { ok: false, message }.
    const addItem = useCallback(async ({ product, fields, values, files }) => {
        const personalization = [];
        const newPhotos = [];

        for (const field of fields) {
            if (field.type === 'PHOTO') {
                const list = files[field.id] ?? [];

                if (list.length > 0) {
                    const stored = list.map(file => {
                        const id = newId();
                        newPhotos.push({ id, file });
                        return { id, name: file.name };
                    });

                    personalization.push({ fieldId: field.id, label: field.label, type: field.type, value: '', photos: stored });
                }

                continue;
            }

            const value = (values[field.id] ?? '').trim();

            if (value) {
                personalization.push({ fieldId: field.id, label: field.label, type: field.type, value });
            }
        }

        const current = itemsRef.current;

        // Същият продукт със същия текст (без снимки) – само увеличаваме бройката.
        if (newPhotos.length === 0) {
            const same = current.find(item =>
                item.productId === product.id &&
                photoIdsOf([item]).length === 0 &&
                sameTexts(item.personalization, personalization)
            );

            if (same) {
                await commit(current.map(item =>
                    item.key === same.key ? { ...item, quantity: clampQuantity(item.quantity + 1) } : item
                ));
                return { ok: true };
            }
        }

        if (current.length >= MAX_CART_ITEMS) {
            return {
                ok: false,
                message: `В една поръчка може да има до ${MAX_CART_ITEMS} различни продукта. Изпратете тази поръчка и направете нова.`,
            };
        }

        if (cartPhotoCount(current) + newPhotos.length > MAX_CART_PHOTOS) {
            return {
                ok: false,
                message: `В една поръчка може да има до ${MAX_CART_PHOTOS} снимки. Изпратете тази поръчка и направете нова.`,
            };
        }

        const item = {
            key: newId(),
            productId: product.id,
            slug: product.slug,
            name: product.name,
            price: Number(product.price) || 0,
            image: product.images?.[0]?.url ?? null,
            quantity: 1,
            personalization,
            addedAt: Date.now(),
        };

        setPhotos(previous => {
            const next = new Map(previous);
            newPhotos.forEach(({ id, file }) => next.set(id, file));
            return next;
        });

        try {
            // Първо снимките, после количката – за да не сочи към липсваща снимка.
            await savePhotos(newPhotos);
        } catch (error) {
            warn(error);
        }

        await commit([...current, item]);
        return { ok: true };
    }, [commit]);

    const setQuantity = useCallback((key, quantity) => {
        commit(itemsRef.current.map(item =>
            item.key === key ? { ...item, quantity: clampQuantity(quantity) } : item
        ));
    }, [commit]);

    const removeItem = useCallback((key) => {
        const removed = itemsRef.current.find(item => item.key === key);

        if (!removed) {
            return;
        }

        const ids = photoIdsOf([removed]);

        commit(itemsRef.current.filter(item => item.key !== key));
        deletePhotos(ids).catch(warn);

        setPhotos(previous => {
            const next = new Map(previous);
            ids.forEach(id => next.delete(id));
            return next;
        });
    }, [commit]);

    const clearCart = useCallback(() => {
        const ids = photoIdsOf(itemsRef.current);

        commit([]);
        deletePhotos(ids).catch(warn);
        setPhotos(new Map());
    }, [commit]);

    const value = useMemo(() => ({
        isReady,
        items,
        photos,
        count: cartCount(items),
        total: cartTotal(items),
        addItem,
        setQuantity,
        removeItem,
        clearCart,
    }), [isReady, items, photos, addItem, setQuantity, removeItem, clearCart]);

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export default CartProvider;
