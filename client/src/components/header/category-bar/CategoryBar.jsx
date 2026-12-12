import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import {
    NAV_TYPE_COUNT,
    PRODUCT_TYPES,
    catalogUrl,
    collectOccasions,
    productImage,
    scrollToCatalog,
} from "../../../utils/catalog";
import "./CategoryBar.css";

function productLabel(count) {
    return count === 1 ? "продукт" : "продукта";
}

function Chevron() {
    return (
        <svg
            className="category-bar-chevron"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M6 9l6 6 6-6" />
        </svg>
    );
}

export default function CategoryBar({ products }) {
    const [openMenu, setOpenMenu] = useState(null);
    const barRef = useRef(null);
    const { pathname } = useLocation();
    const [searchParams] = useSearchParams();

    const onCatalog = pathname === "/products";
    const activeType = onCatalog ? searchParams.get("vid") : null;

    // Видовете с поне един продукт, с брой и снимка за менюто.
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

    const navTypes = types.filter((type) =>
        PRODUCT_TYPES.slice(0, NAV_TYPE_COUNT).some((t) => t.key === type.key)
    );

    const occasions = useMemo(() => collectOccasions(products), [products]);

    // Затваряме отвореното меню при клик извън лентата или с Esc.
    useEffect(() => {
        if (!openMenu) return undefined;

        const handlePointerDown = (event) => {
            if (!barRef.current?.contains(event.target)) setOpenMenu(null);
        };
        const handleKeyDown = (event) => {
            if (event.key === "Escape") setOpenMenu(null);
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [openMenu]);

    const toggle = (menu) =>
        setOpenMenu((current) => (current === menu ? null : menu));

    const handlePick = () => {
        setOpenMenu(null);
        scrollToCatalog();
    };

    return (
        <nav ref={barRef} className="category-bar" aria-label="Категории">
            <div className="category-bar-inner">
                <button
                    type="button"
                    className={`category-bar-all ${openMenu === "gifts" ? "open" : ""}`}
                    aria-expanded={openMenu === "gifts"}
                    aria-controls="gifts-menu"
                    onClick={() => toggle("gifts")}
                >
                    Всички подаръци
                    <Chevron />
                </button>

                <button
                    type="button"
                    className={`category-bar-drop ${openMenu === "occasions" ? "open" : ""}`}
                    aria-expanded={openMenu === "occasions"}
                    aria-controls="occasions-menu"
                    onClick={() => toggle("occasions")}
                >
                    Поводи
                    <Chevron />
                </button>

                {navTypes.map((type) => (
                    <Link
                        key={type.key}
                        to={catalogUrl({ vid: type.key })}
                        className={`category-bar-link ${activeType === type.key ? "active" : ""}`}
                        aria-current={activeType === type.key ? "page" : undefined}
                        onClick={handlePick}
                    >
                        {type.label}
                    </Link>
                ))}
            </div>

            {openMenu === "gifts" && (
                <div className="mega-menu" id="gifts-menu">
                    <div className="mega-menu-inner">
                        <p className="mega-menu-title">Подаръци по вид</p>

                        <div className="mega-menu-types">
                            {types.map((type) => (
                                <Link
                                    key={type.key}
                                    to={catalogUrl({ vid: type.key })}
                                    className="mega-menu-type"
                                    onClick={handlePick}
                                >
                                    <img src={type.image} alt="" loading="lazy" />
                                    <span>
                                        <b>{type.label}</b>
                                        <small>
                                            {type.count} {productLabel(type.count)}
                                        </small>
                                    </span>
                                </Link>
                            ))}
                        </div>

                        <Link
                            to={catalogUrl()}
                            className="mega-menu-all"
                            onClick={handlePick}
                        >
                            Виж всички →
                        </Link>
                    </div>
                </div>
            )}

            {openMenu === "occasions" && (
                <div className="mega-menu" id="occasions-menu">
                    <div className="mega-menu-inner">
                        <p className="mega-menu-title">Подаръци по повод</p>

                        <ul className="mega-menu-occasions">
                            {occasions.map((occasion) => (
                                <li key={occasion.id}>
                                    <Link
                                        to={catalogUrl({ povod: occasion.slug })}
                                        onClick={handlePick}
                                    >
                                        {occasion.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}
        </nav>
    );
}
