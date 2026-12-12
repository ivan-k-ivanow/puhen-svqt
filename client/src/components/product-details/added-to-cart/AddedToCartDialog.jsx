import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import useCart from '../../../contexts/useCart';
import { formatMoney } from '../../../utils/orders';
import { productsLabel } from '../../../utils/cart';
import './AddedToCartDialog.css';

const FOCUSABLE = 'a[href], button:not([disabled])';

// Потвърждение след „Добави в количката“: към количката или продължи пазаруването.
// Не е <dialog> с showModal(): при затваряне браузърът връща фокуса с плавно скролиране,
// което на телефон оставя следващата страница леко надолу.
export default function AddedToCartDialog({ product, onClose }) {
    const boxRef = useRef(null);
    const onCloseRef = useRef(onClose);
    const { count, total } = useCart();

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        const box = boxRef.current;
        const previous = document.activeElement;

        box?.querySelector(FOCUSABLE)?.focus({ preventScroll: true });

        const handleKey = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onCloseRef.current();
                return;
            }

            // Фокусът остава в прозорчето.
            if (event.key === 'Tab' && box) {
                const items = [...box.querySelectorAll(FOCUSABLE)];
                const first = items[0];
                const last = items[items.length - 1];

                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first?.focus();
                }
            }
        };

        document.addEventListener('keydown', handleKey);

        return () => {
            document.removeEventListener('keydown', handleKey);

            // Обратно на бутона „Добави в количката“, ако още сме на продукта.
            if (previous instanceof HTMLElement && previous.isConnected) {
                previous.focus({ preventScroll: true });
            }
        };
    }, []);

    const image = product.images?.[0]?.url;

    return (
        <div
            className="added-dialog-backdrop"
            onClick={event => {
                // Клик извън прозорчето го затваря.
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                ref={boxRef}
                className="added-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="added-dialog-title"
            >
                <div className="added-dialog-head">
                    <span className="added-dialog-check" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 12l5 5 9-10" />
                        </svg>
                    </span>
                    <h2 id="added-dialog-title" className="added-dialog-title">Добавено в количката</h2>
                    <button type="button" className="added-dialog-close" aria-label="Затвори" onClick={onClose}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                            <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                    </button>
                </div>

                <div className="added-dialog-product">
                    {image && <img src={image} alt="" />}
                    <div>
                        <span className="added-dialog-name">{product.name}</span>
                        {Number(product.price) > 0 && (
                            <span className="added-dialog-price">{formatMoney(product.price)}</span>
                        )}
                    </div>
                </div>

                <p className="added-dialog-summary">
                    В количката: {productsLabel(count)} · {formatMoney(total)}
                </p>

                <div className="added-dialog-actions">
                    <Link to="/cart" className="added-dialog-btn" onClick={onClose}>
                        Към количката
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M5 12h14M13 6l6 6-6 6" />
                        </svg>
                    </Link>
                    <button type="button" className="added-dialog-btn added-dialog-btn--light" onClick={onClose}>
                        Продължи пазаруването
                    </button>
                </div>
            </div>
        </div>
    );
}
