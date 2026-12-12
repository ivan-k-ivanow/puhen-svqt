import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import ProductCard from "./product-card/ProductCard";
import ProductFilters from "./product-filters.jsx/ProductFilters";
import Pagination from "./pagination/Pagination";
import "./Catalog.css";
import { useCatalogProducts } from "../../utils/use-catalog-products";
import {
    collectOccasions,
    findProductType,
    matchesQuery,
} from "../../utils/catalog";

const PER_PAGE = 12;

function productLabel(count) {
    return count === 1 ? "продукт" : "продукта";
}

export default function Products() {
    const { products, loading } = useCatalogProducts();
    const [searchParams, setSearchParams] = useSearchParams();
    const [sort, setSort] = useState("");

    // Филтрите идват от адреса, за да работят линковете от навигацията:
    // ?vid=buketi (вид подарък), ?povod=rozhden-den (повод), ?q=купол (търсене).
    const typeKey = searchParams.get("vid") ?? "";
    const occasionSlug = searchParams.get("povod") ?? "";
    const query = (searchParams.get("q") ?? "").trim();
    const activeType = findProductType(typeKey);

    // Страницата се връща на 1 при всяка смяна на филтъра или подредбата.
    const filterKey = `${typeKey}|${occasionSlug}|${query}|${sort}`;
    const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
    const page = pageState.key === filterKey ? pageState.page : 1;

    const allOccasions = useMemo(() => collectOccasions(products), [products]);
    const selectedOccasion = allOccasions.find(
        (occasion) => occasion.slug === occasionSlug
    );
    const selectedCategory = selectedOccasion?.id ?? "all";

    // Продуктите след вида и търсенето – от тях са бройките в бутоните с поводи.
    const baseProducts = useMemo(
        () =>
            products.filter(
                (product) =>
                    (!activeType || activeType.test(product)) &&
                    matchesQuery(product, query)
            ),
        [products, activeType, query]
    );

    const categories = useMemo(() => {
        const list = collectOccasions(baseProducts);

        if (selectedOccasion && !list.some((c) => c.id === selectedOccasion.id)) {
            list.push({ ...selectedOccasion, count: 0 });
        }

        return list;
    }, [baseProducts, selectedOccasion]);

    const visibleProducts = useMemo(() => {
        let list =
            selectedCategory === "all"
                ? baseProducts
                : baseProducts.filter((product) =>
                      product.categories?.some(
                          (category) => category.id === selectedCategory
                      )
                  );

        if (sort) {
            list = [...list].sort((a, b) =>
                a.name.localeCompare(b.name, "bg")
            );
            if (sort === "za") list.reverse();
        }

        return list;
    }, [baseProducts, selectedCategory, sort]);

    const totalPages = Math.max(1, Math.ceil(visibleProducts.length / PER_PAGE));
    const currentPage = Math.min(page, totalPages);
    const pageProducts = visibleProducts.slice(
        (currentPage - 1) * PER_PAGE,
        currentPage * PER_PAGE
    );

    const filterName = [activeType?.label, selectedOccasion?.name]
        .filter(Boolean)
        .join(" · ");
    const hasFilter = Boolean(activeType || selectedOccasion || query);

    const updateFilters = (changes) => {
        const next = new URLSearchParams(searchParams);

        Object.entries(changes).forEach(([key, value]) => {
            if (value) next.set(key, value);
            else next.delete(key);
        });

        setSearchParams(next, { replace: true, preventScrollReset: true });
    };

    const handleCategoryChange = (categoryId) => {
        const occasion = allOccasions.find((item) => item.id === categoryId);
        updateFilters({ povod: occasion?.slug ?? "" });
    };

    const handleClear = () => {
        updateFilters({ vid: "", povod: "", q: "" });
    };

    const handleSortChange = (value) => {
        setSort(value);
    };

    const handlePageChange = (nextPage) => {
        setPageState({ key: filterKey, page: nextPage });
        document
            .getElementById("products")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    return (
        <section className="products" id="products">
            <div className="products-header">
                <h2>Нашите продукти</h2>

                <p>
                    Открийте ръчно изработени подаръци за
                    специалните моменти в живота.
                </p>
            </div>

            <div className="shop-bar">
                <ProductFilters
                    categories={categories}
                    totalCount={baseProducts.length}
                    selectedCategory={selectedCategory}
                    onCategoryChange={handleCategoryChange}
                />

                <div className="shop-meta">
                    <div className="shop-result">
                        <p className="shop-count">
                            <b>{visibleProducts.length}</b>{" "}
                            {productLabel(visibleProducts.length)}
                            {filterName && ` в „${filterName}“`}
                            {query && ` за „${query}“`}
                        </p>

                        {hasFilter && (
                            <button
                                type="button"
                                className="shop-clear"
                                onClick={handleClear}
                            >
                                Изчисти филтъра
                            </button>
                        )}
                    </div>

                    <div className="shop-sort">
                        <label htmlFor="sort-by">Подреди по</label>
                        <span className="shop-select">
                            <select
                                id="sort-by"
                                value={sort}
                                onChange={(e) => handleSortChange(e.target.value)}
                            >
                                <option value="">Препоръчани</option>
                                <option value="az">Име: А – Я</option>
                                <option value="za">Име: Я – А</option>
                            </select>
                            <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <path d="M6 9l6 6 6-6" />
                            </svg>
                        </span>
                    </div>
                </div>
            </div>

            <div className="products-grid">
                {pageProducts.map((product) => (
                    <ProductCard product={product} key={product.id} />
                ))}
            </div>

            {!loading && visibleProducts.length === 0 && (
                <p className="products-empty">
                    {query
                        ? `Няма намерени подаръци за „${query}“.`
                        : "Няма продукти в тази категория."}
                </p>
            )}

            <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={handlePageChange}
            />
        </section>
    );
}
