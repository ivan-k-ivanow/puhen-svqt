// Количката се пази в браузъра (IndexedDB) – заедно със снимките за персонализация.
// Снимките стоят тук, докато клиентът изпрати поръчката, и тогава се качват.
// Ако браузърът не позволи IndexedDB (напр. някой режим „инкогнито“),
// количката работи само докато страницата е отворена.

const DB_NAME = 'puhen-svqt';
const DB_VERSION = 1;
const CART_STORE = 'cart';
const PHOTO_STORE = 'cart-photos';
const CART_KEY = 'current';

// Количка, която не е пипана 30 дни, се изчиства.
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

let dbRequest = null;

function openDb() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB is not available.'));
            return;
        }

        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
            const db = request.result;

            if (!db.objectStoreNames.contains(CART_STORE)) {
                db.createObjectStore(CART_STORE);
            }

            if (!db.objectStoreNames.contains(PHOTO_STORE)) {
                db.createObjectStore(PHOTO_STORE);
            }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('IndexedDB is blocked.'));
    });
}

function getDb() {
    if (!dbRequest) {
        dbRequest = openDb().catch((error) => {
            dbRequest = null;
            throw error;
        });
    }

    return dbRequest;
}

function done(transaction) {
    return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error('Transaction aborted.'));
    });
}

function result(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function photoIdsOf(items) {
    return items.flatMap(item =>
        item.personalization.flatMap(entry => (entry.photos ?? []).map(photo => photo.id))
    );
}

// Връща { items, photos: Map(id → File) }.
export async function loadCart() {
    const db = await getDb();
    const transaction = db.transaction([CART_STORE, PHOTO_STORE], 'readwrite');
    const cartStore = transaction.objectStore(CART_STORE);
    const photoStore = transaction.objectStore(PHOTO_STORE);

    const record = await result(cartStore.get(CART_KEY));
    const isFresh = record && Array.isArray(record.items) && Date.now() - (record.updatedAt ?? 0) < MAX_AGE_MS;
    const items = isFresh ? record.items : [];

    if (!isFresh && record) {
        cartStore.delete(CART_KEY);
    }

    const wanted = new Set(photoIdsOf(items));
    const photos = new Map();
    const keys = await result(photoStore.getAllKeys());

    for (const key of keys) {
        if (!wanted.has(key)) {
            // Снимка от премахнат продукт или стара количка.
            photoStore.delete(key);
            continue;
        }

        const stored = await result(photoStore.get(key));

        if (stored?.data) {
            photos.set(key, new File([stored.data], stored.name || 'snimka.jpg', { type: stored.type || 'image/jpeg' }));
        }
    }

    await done(transaction);

    // Продукт, чиято снимка липсва, не може да се поръча – махаме го.
    const complete = items.filter(item => photoIdsOf([item]).every(id => photos.has(id)));

    return { items: complete, photos };
}

export async function saveCart(items) {
    const db = await getDb();
    const transaction = db.transaction(CART_STORE, 'readwrite');
    transaction.objectStore(CART_STORE).put({ items, updatedAt: Date.now() }, CART_KEY);
    await done(transaction);
}

// Пазим байтовете, а не самия File – така работи и на по-стар Safari.
export async function savePhotos(entries) {
    const prepared = await Promise.all(entries.map(async ({ id, file }) => ({
        id,
        value: { name: file.name, type: file.type, data: await file.arrayBuffer() },
    })));

    const db = await getDb();
    const transaction = db.transaction(PHOTO_STORE, 'readwrite');
    const store = transaction.objectStore(PHOTO_STORE);

    for (const { id, value } of prepared) {
        store.put(value, id);
    }

    await done(transaction);
}

export async function deletePhotos(ids) {
    if (ids.length === 0) {
        return;
    }

    const db = await getDb();
    const transaction = db.transaction(PHOTO_STORE, 'readwrite');
    const store = transaction.objectStore(PHOTO_STORE);

    for (const id of ids) {
        store.delete(id);
    }

    await done(transaction);
}

export { photoIdsOf };
