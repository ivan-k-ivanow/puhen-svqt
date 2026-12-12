import { Link } from "react-router";
import HeaderSearch from "./search/HeaderSearch";
import CategoryBar from "./category-bar/CategoryBar";
import { useCatalogProducts } from "../../utils/use-catalog-products";
import "./Header.css";

export default function Header() {
    const { products } = useCatalogProducts();

    return (
        <header className="site-header">
            <div className="site-header-top">
                <Link to="/" className="site-header-logo">
                    <img
                        src="/images/logo-puhen-svyat.png"
                        alt="Пухен Свят – начало"
                        width="153"
                        height="51"
                    />
                </Link>

                <HeaderSearch products={products} />
            </div>

            <CategoryBar products={products} />
        </header>
    );
}
