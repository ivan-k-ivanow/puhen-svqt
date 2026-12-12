import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import useCart from '../../../contexts/useCart';
import { formatMoney } from '../../../utils/orders';
import { cartParams, trackMeta } from '../../../utils/meta-pixel';
import { cartCount, cartTotal, productsLabel, withCatalogData } from '../../../utils/cart';
import CartPersonalization from '../../cart/CartPersonalization';
import './CartButton.css';

// Мини количката се отваря само на компютър; на телефон иконата води към /cart.
const DESKTOP_QUERY = '(min-width: 901px)';

function BagIcon() {
    return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 8h14l-1.2 12.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5 8z" />
            <path d="M9 10V6.5a3 3 0 0 1 6 0V10" />
        </svg>
    );
}

function MiniCart({ products, onClose }) {
    const navigate = useNavigate();
    const { items: stored, photos } = useCart();
    // Цените са от каталога, ако вече е зареден.
    const items = withCatalogData(stored, products);
    const count = cartCount(items);
    const total = cartTotal(items);

    if (items.length === 0) {
        return (
            <div className="mini-cart-empty">
                <p>Количката е празна.</p>
                <Link to="/products" className="mini-cart-link" onClick={onClose}>Разгледай подаръците</Link>
            </div>
        );
    }

    const goToCheckout = () => {
        trackMeta('InitiateCheckout', cartParams(items));
        onClose();
        navigate('/order');
    };

    return (
        <>
            <p className="mini-cart-title">Количка · {productsLabel(count)}</p>

            <ul className="mini-cart-items">
                {items.map(item => (
                    <li className="mini-cart-item" key={item.key}>
                        {item.image ? <img src={item.image} alt="" /> : <span className="mini-cart-noimage" />}
                        <div className="mini-cart-info">
                            <span className="mini-cart-name">{item.name}</span>
                            <CartPersonalization item={item} photos={photos} compact />
                            <span className="mini-cart-price">
                                {item.quantity} × {formatMoney(item.price)}
                            </span>
                        </div>
                    </li>
                ))}
            </ul>

            <div className="mini-cart-total">
                <span>Общо</span>
                <strong>{formatMoney(total)}</strong>
            </div>

            <div className="mini-cart-actions">
                <Link to="/cart" className="mini-cart-btn mini-cart-btn--light" onClick={onClose}>Виж количката</Link>
                <button type="button" className="mini-cart-btn" onClick={goToCheckout}>Към поръчката</button>
            </div>
        </>
    );
}

export default function CartButton({ products }) {
    const { count } = useCart();
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);
    const [openedAt, setOpenedAt] = useState(pathname);
    const wrapRef = useRef(null);

    // Смяна на страницата затваря мини количката.
    if (open && openedAt !== pathname) {
        setOpen(false);
    }

    useEffect(() => {
        if (!open) {
            return undefined;
        }

        const handlePointer = (event) => {
            if (!wrapRef.current?.contains(event.target)) {
                setOpen(false);
            }
        };

        const handleKey = (event) => {
            if (event.key === 'Escape') {
                setOpen(false);
                wrapRef.current?.querySelector('.cart-button')?.focus();
            }
        };

        document.addEventListener('pointerdown', handlePointer);
        document.addEventListener('keydown', handleKey);

        return () => {
            document.removeEventListener('pointerdown', handlePointer);
            document.removeEventListener('keydown', handleKey);
        };
    }, [open]);

    const handleClick = (event) => {
        // На /cart няма нужда от мини количката.
        if (pathname === '/cart' || !window.matchMedia(DESKTOP_QUERY).matches) {
            return;
        }

        event.preventDefault();
        setOpenedAt(pathname);
        setOpen(previous => !previous);
    };

    const label = count > 0 ? `Количка, ${productsLabel(count)}` : 'Количка, празна';

    return (
        <div className="cart-button-wrap" ref={wrapRef}>
            <Link
                to="/cart"
                className={`cart-button ${open ? 'open' : ''}`}
                aria-label={label}
                aria-expanded={open}
                aria-haspopup="dialog"
                onClick={handleClick}
            >
                <span className="cart-button-icon">
                    <BagIcon />
                    {count > 0 && <span className="cart-badge" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
                </span>
                <span className="cart-button-label" aria-hidden="true">Количка</span>
            </Link>

            {open && (
                <div className="mini-cart" role="dialog" aria-label="Количка">
                    <MiniCart products={products} onClose={() => setOpen(false)} />
                </div>
            )}
        </div>
    );
}
