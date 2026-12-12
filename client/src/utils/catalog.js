// Общи помощници за каталога: видове подаръци, поводи, търсене и линкове.
// Ползват ги и навигацията в хедъра, и самият каталог.

const nameHas = (pattern) => (product) => pattern.test(product.name ?? "");

const inCategory = (categoryName) => (product) =>
    (product.categories ?? []).some(
        (category) =>
            category.name?.toLocaleLowerCase("bg") ===
            categoryName.toLocaleLowerCase("bg")
    );

// Видовете подаръци се разпознават по името на продукта (в базата няма отделно поле).
// В лентата под логото са първите NAV_TYPE_COUNT, в менюто „Всички подаръци“ – всички.
// `picture` избира кой продукт дава снимката в менюто; без него – първият.
export const PRODUCT_TYPES = [
    { key: "buketi", label: "Букети", test: nameHas(/букет/i) },
    { key: "kutii", label: "Кутии", test: nameHas(/кути/i) },
    { key: "kupoli", label: "Куполи", test: nameHas(/купол/i) },
    { key: "orhidei", label: "Орхидеи", test: nameHas(/орхиде/i) },
    { key: "ramki", label: "Рамки", test: nameHas(/рамк/i) },
    {
        key: "pleteni-igrachki",
        label: "Плетени играчки",
        test: inCategory("Плетени играчки"),
    },
    {
        key: "za-gosti",
        label: "Подаръци за гости",
        test: (product) =>
            /подар\S* за гост/i.test(
                `${product.name ?? ""} ${product.shortDescription ?? ""}`
            ),
        picture: /свещ/i,
    },
    { key: "kashpi-i-vazi", label: "Кашпи и вази", test: nameHas(/кашп|ваза/i) },
    {
        key: "knigi-za-pozhelaniya",
        label: "Книги за пожелания",
        test: nameHas(/книга за пожелания/i),
    },
    {
        key: "knigorazdeliteli",
        label: "Книгоразделители",
        test: nameHas(/книгоразделител/i),
    },
];

export const NAV_TYPE_COUNT = 6;

export function findProductType(key) {
    return PRODUCT_TYPES.find((type) => type.key === key);
}

// Ред на поводите в менюто. Поводи, които ги няма тук, отиват най-отзад по азбучен ред.
const OCCASION_ORDER = [
    "коледа",
    "рожден ден",
    "свети валентин",
    "8-ми март",
    "за учител",
    "за лекар",
    "завършване",
    "за бебе",
    "кръщене",
    "юбилей",
    "без повод",
    "плетени играчки",
];

function occasionRank(name) {
    const index = OCCASION_ORDER.indexOf(name.toLocaleLowerCase("bg"));
    return index === -1 ? OCCASION_ORDER.length : index;
}

// Латиница за адреса: „Рожден ден“ → „rozhden-den“.
const LATIN = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z",
    и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
    р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch",
    ш: "sh", щ: "sht", ъ: "a", ь: "y", ю: "yu", я: "ya",
};

// Номер на продукта: 7 → "PS-007". Ползва се като № на артикул в описа на Еконт.
export function productCode(code) {
    return Number.isInteger(code) ? `PS-${String(code).padStart(3, "0")}` : "";
}

export function slugify(text) {
    return [...(text ?? "").toLocaleLowerCase("bg")]
        .map((letter) => LATIN[letter] ?? letter)
        .join("")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

// Всички поводи (категории) от продуктите, с броя продукти, в реда от менюто.
export function collectOccasions(products) {
    const map = new Map();

    products.forEach((product) => {
        (product.categories ?? []).forEach((category) => {
            const entry = map.get(category.id);
            if (entry) {
                entry.count += 1;
            } else {
                map.set(category.id, {
                    ...category,
                    slug: slugify(category.name),
                    count: 1,
                });
            }
        });
    });

    return [...map.values()].sort(
        (a, b) =>
            occasionRank(a.name) - occasionRank(b.name) ||
            a.name.localeCompare(b.name, "bg")
    );
}

export function matchesQuery(product, query) {
    const needle = query.trim().toLocaleLowerCase("bg");
    if (!needle) return true;

    return `${product.name ?? ""} ${product.shortDescription ?? ""}`
        .toLocaleLowerCase("bg")
        .includes(needle);
}

// Адрес към каталога с филтър: { vid, povod, q }.
export function catalogUrl(filters = {}) {
    const params = new URLSearchParams();

    Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
    });

    const search = params.toString();
    return search ? `/products?${search}` : "/products";
}

// След като навигацията смени филтъра, показваме продуктите.
export function scrollToCatalog() {
    window.setTimeout(() => {
        document
            .getElementById("products")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
}

export function productImage(product) {
    return product?.images?.[0]?.url || "/images/bouquet.jpg";
}
