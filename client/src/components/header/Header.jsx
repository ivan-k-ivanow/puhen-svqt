import { useCallback, useState } from "react";
import { Link } from "react-router";
import HeaderSearch from "./search/HeaderSearch";
import CategoryBar from "./category-bar/CategoryBar";
import MobileMenu from "./mobile-menu/MobileMenu";
import CartButton from "./cart-button/CartButton";
import { useCatalogProducts } from "../../utils/use-catalog-products";
import "./Header.css";

export default function Header() {
    const { products } = useCatalogProducts();
    const [menuOpen, setMenuOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);

    const closeMenu = useCallback(() => setMenuOpen(false), []);

    // Телефон: лупата показва търсачката на ред под хедъра.
    const toggleSearch = () => {
        const next = !searchOpen;
        setSearchOpen(next);
        if (next) {
            window.setTimeout(
                () => document.getElementById("site-search-input")?.focus(),
                0
            );
        }
    };

    return (
        <header className={`site-header ${searchOpen ? "search-open" : ""}`}>
            <div className="site-header-top">
                <button
                    type="button"
                    className="site-header-icon site-header-burger"
                    aria-label="Отвори менюто"
                    aria-expanded={menuOpen}
                    aria-controls="mobile-menu"
                    onClick={() => setMenuOpen(true)}
                >
                    <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        aria-hidden="true"
                    >
                        <path d="M4 7h16M4 12h16M4 17h16" />
                    </svg>
                </button>

                <Link to="/" className="site-header-logo">
                    <img
                        src="/images/logo-puhen-svyat.png"
                        alt="Пухен Свят – начало"
                        width="153"
                        height="51"
                    />
                </Link>

                <button
                    type="button"
                    className={`site-header-icon site-header-search-toggle ${searchOpen ? "open" : ""}`}
                    aria-label="Търси"
                    aria-expanded={searchOpen}
                    aria-controls="site-search-input"
                    onClick={toggleSearch}
                >
                    <svg
                        width="22"
                        height="22"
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
                </button>

                <HeaderSearch products={products} />

                <div className="site-header-actions">
                    <CartButton products={products} />
                </div>
            </div>

            <CategoryBar products={products} />

            <MobileMenu products={products} open={menuOpen} onClose={closeMenu} />
        </header>
    );
}
