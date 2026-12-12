import { useMemo } from "react";
import {
    NAV_TYPE_COUNT,
    PRODUCT_TYPES,
    collectOccasions,
    productImage,
} from "../../utils/catalog";

// Данните за менютата: видовете подаръци (с брой и снимка) и поводите.
// Ползват ги лентата с категориите (компютър) и страничното меню (телефон).
export function useNavData(products) {
    const types = useMemo(
        () =>
            PRODUCT_TYPES.map((type) => {
                const items = products.filter(type.test);
                const picture =
                    (type.picture &&
                        items.find((product) => type.picture.test(product.name))) ||
                    items[0];

                return { ...type, count: items.length, image: productImage(picture) };
            }).filter((type) => type.count > 0),
        [products]
    );

    const navTypes = useMemo(
        () =>
            types.filter((type) =>
                PRODUCT_TYPES.slice(0, NAV_TYPE_COUNT).some((t) => t.key === type.key)
            ),
        [types]
    );

    const occasions = useMemo(() => collectOccasions(products), [products]);

    return { types, navTypes, occasions };
}

export function productLabel(count) {
    return count === 1 ? "продукт" : "продукта";
}
