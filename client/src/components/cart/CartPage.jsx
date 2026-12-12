import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import useCart from '../../contexts/useCart';
import { useCatalogProducts } from '../../utils/use-catalog-products';
import { MAX_QUANTITY, cartCount, cartTotal, productsLabel, withCatalogData } from '../../utils/cart';
import { formatMoney } from '../../utils/orders';
import { cartParams, trackMeta } from '../../utils/meta-pixel';
import CartPersonalization from './CartPersonalization';
import './CartPage.css';

function Icon({ children, size = 18 }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {children}
        </svg>
    );
}

// Бройка: − [число] +. Числото може и да се напише.
function QuantityInput({ item, onChange }) {
    const [draft, setDraft] = useState(String(item.quantity));

    const commit = () => {
        const number = Number(draft);

        if (!Number.isFinite(number) || number < 1) {
            setDraft(String(item.quantity));
            return;
        }

        onChange(number);
    };

    return (
        <div className="ct-qty">
            <button
                type="button"
                className="ct-qty-btn"
                aria-label={`Една бройка по-малко от ${item.name}`}
                disabled={item.quantity <= 1}
                onClick={() => onChange(item.quantity - 1)}
            >
                <Icon size={16}><path d="M5 12h14" /></Icon>
            </button>
            <input
                className="ct-qty-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label={`Бройки от ${item.name}`}
                value={draft}
                onChange={event => setDraft(event.target.value.replace(/\D/g, '').slice(0, 3))}
                onBlur={commit}
                onKeyDown={event => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        commit();
                    }
                }}
            />
            <button
                type="button"
                className="ct-qty-btn"
                aria-label={`Една бройка повече от ${item.name}`}
                disabled={item.quantity >= MAX_QUANTITY}
                onClick={() => onChange(item.quantity + 1)}
            >
                <Icon size={16}><path d="M12 5v14M5 12h14" /></Icon>
            </button>
        </div>
    );
}

function CartRow({ item, photos, onQuantity, onRemove }) {
    const productUrl = item.slug ? `/products/${item.slug}` : '/products';

    return (
        <li className={`ct-item ${item.unavailable ? 'is-unavailable' : ''}`}>
            <Link to={productUrl} className="ct-item-image" tabIndex={-1} aria-hidden="true">
                {item.image ? <img src={item.image} alt="" /> : <span className="ct-item-noimage" />}
            </Link>

            <div className="ct-item-body">
                <div className="ct-item-head">
                    <Link to={productUrl} className="ct-item-name">{item.name}</Link>
                    {item.price > 0 && (
                        <span className="ct-item-unit">{formatMoney(item.price)} / бр.</span>
                    )}
                </div>

                {item.unavailable && (
                    <p className="ct-item-warning">Този продукт вече не се предлага. Премахнете го, за да продължите.</p>
                )}

                <CartPersonalization item={item} photos={photos} />

                <div className="ct-item-actions">
                    <QuantityInput key={item.quantity} item={item} onChange={onQuantity} />

                    <span className="ct-item-total">{formatMoney(item.price * item.quantity)}</span>

                    <button type="button" className="ct-remove" onClick={onRemove}>
                        <Icon size={16}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></Icon>
                        Премахни
                    </button>
                </div>
            </div>
        </li>
    );
}

export default function CartPage() {
    const navigate = useNavigate();
    const { isReady, items, photos, setQuantity, removeItem } = useCart();
    const { products } = useCatalogProducts();

    const viewItems = withCatalogData(items, products);
    const count = cartCount(viewItems);
    const total = cartTotal(viewItems);
    const hasUnavailable = viewItems.some(item => item.unavailable);

    if (!isReady) {
        return <main className="ct-page ct-loading" aria-busy="true" />;
    }

    if (items.length === 0) {
        return (
            <main className="ct-page ct-empty">
                <span className="ct-empty-icon" aria-hidden="true">
                    <Icon size={34}><path d="M6 8h12l-1 12H7L6 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></Icon>
                </span>
                <h1 className="ct-title">Количката е празна</h1>
                <p className="ct-subtitle">Разгледайте подаръците и добавете нещо, което да персонализираме специално за вас.</p>
                <Link to="/products" className="ct-btn">Към подаръците</Link>
            </main>
        );
    }

    const goToCheckout = () => {
        trackMeta('InitiateCheckout', cartParams(viewItems));
        navigate('/order');
    };

    return (
        <main className="ct-page">
            <Link to="/products" className="ct-back">
                <Icon size={16}><path d="M19 12H5M11 6l-6 6 6 6" /></Icon>
                Продължи пазаруването
            </Link>

            <div className="ct-head">
                <h1 className="ct-title">Количка</h1>
                <p className="ct-subtitle">{productsLabel(count)} · проверете персонализацията, преди да продължите.</p>
            </div>

            <div className="ct-layout">
                <ul className="ct-items">
                    {viewItems.map(item => (
                        <CartRow
                            key={item.key}
                            item={item}
                            photos={photos}
                            onQuantity={quantity => setQuantity(item.key, quantity)}
                            onRemove={() => removeItem(item.key)}
                        />
                    ))}
                </ul>

                <div className="ct-summary-wrap">
                    <aside className="ct-summary" aria-labelledby="ct-summary-title">
                        <h2 id="ct-summary-title" className="ct-summary-title">Обобщение</h2>

                        <div className="ct-sum-row">
                            <span>Продукти</span>
                            <span>{count} бр.</span>
                        </div>
                        <div className="ct-sum-row ct-sum-total">
                            <span>Общо за продуктите</span>
                            <strong>{formatMoney(total)}</strong>
                        </div>

                        {hasUnavailable && (
                            <p className="ct-warning" role="alert">Премахнете продуктите, които вече не се предлагат, за да продължите.</p>
                        )}

                        <button type="button" className="ct-btn" disabled={hasUnavailable} onClick={goToCheckout}>
                            Към поръчката
                            <Icon><path d="M5 12h14M13 6l6 6-6 6" /></Icon>
                        </button>

                        <p className="ct-note">Плащате с наложен платеж при получаване. Ще се свържем с вас, за да потвърдим детайлите.</p>
                    </aside>
                </div>
            </div>
        </main>
    );
}
