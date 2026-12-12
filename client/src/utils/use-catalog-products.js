import { useEffect, useState } from "react";
import { getProductsCached } from "../services/products";

// Продуктите от магазина за хедъра и каталога (една заявка за двата).
export function useCatalogProducts() {
    const [state, setState] = useState({ products: [], loading: true });

    useEffect(() => {
        let active = true;

        getProductsCached()
            .then((products) => {
                if (active) setState({ products, loading: false });
            })
            .catch((error) => {
                console.error(error);
                if (active) setState({ products: [], loading: false });
            });

        return () => {
            active = false;
        };
    }, []);

    return state;
}
