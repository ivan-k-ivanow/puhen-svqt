import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
    catalogUrl,
    matchesQuery,
    productImage,
    scrollToCatalog,
} from "../../../utils/catalog";
import "./HeaderSearch.css";

const MAX_SUGGESTIONS = 5;

function resultLabel(count) {
    return count === 1 ? "резултат" : "резултата";
}

export default function HeaderSearch({ products }) {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
    const [open, setOpen] = useState(false);
    const formRef = useRef(null);

    const trimmed = query.trim();

    const results = useMemo(
        () =>
            trimmed
                ? products.filter((product) => matchesQuery(product, trimmed))
                : [],
        [products, trimmed]
    );

    // Затваряме подсказките при клик извън търсачката или с Esc.
    useEffect(() => {
        if (!open) return undefined;

        const handlePointerDown = (event) => {
            if (!formRef.current?.contains(event.target)) setOpen(false);
        };
        const handleKeyDown = (event) => {
            if (event.key === "Escape") setOpen(false);
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    const handleSubmit = (event) => {
        event.preventDefault();
        if (!trimmed) return;

        setOpen(false);
        navigate(catalogUrl({ q: trimmed }));
        scrollToCatalog();
    };

    const handlePick = () => {
        setOpen(false);
        setQuery("");
    };

    return (
        <form
            ref={formRef}
            className="site-search"
            role="search"
            onSubmit={handleSubmit}
        >
            <label className="visually-hidden" htmlFor="site-search-input">
                Търси в магазина
            </label>

            <svg
                className="site-search-icon"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
            </svg>

            <input
                id="site-search-input"
                type="search"
                autoComplete="off"
                placeholder="Търси подарък – букет, купол, рамка…"
                value={query}
                onChange={(event) => {
                    setQuery(event.target.value);
                    setOpen(true);
                }}
                onFocus={() => setOpen(true)}
            />

            <button className="site-search-button" type="submit">
                Търси
            </button>

            {open && trimmed && (
                <div className="site-search-results">
                    {results.length > 0 ? (
                        <>
                            <ul>
                                {results.slice(0, MAX_SUGGESTIONS).map((product) => (
                                    <li key={product.id}>
                                        <Link
                                            className="site-search-item"
                                            to={`/products/${product.slug}`}
                                            onClick={handlePick}
                                        >
                                            <img src={productImage(product)} alt="" />
                                            <span>
                                                <b>{product.name}</b>
                                                {product.shortDescription && (
                                                    <small>{product.shortDescription}</small>
                                                )}
                                            </span>
                                            <em>{product.price} €</em>
                                        </Link>
                                    </li>
                                ))}
                            </ul>

                            <button className="site-search-all" type="submit">
                                Виж всички {results.length} {resultLabel(results.length)} →
                            </button>
                        </>
                    ) : (
                        <p className="site-search-empty">
                            Няма намерени подаръци за „{trimmed}“. Опитайте с
                            „букет“ или „купол“.
                        </p>
                    )}
                </div>
            )}
        </form>
    );
}
