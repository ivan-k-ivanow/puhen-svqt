import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { submitWebsiteOrder } from '../../services/website-orders';
import { getAttribution } from '../../utils/attribution';
import './OrderCheckout.css';
import { cartParams, trackMeta } from '../../utils/meta-pixel';
import useCart from '../../contexts/useCart';
import { useCatalogProducts } from '../../utils/use-catalog-products';
import { cartCount, cartTotal, productsLabel, withCatalogData } from '../../utils/cart';
import { formatMoney } from '../../utils/orders';
import CartPersonalization from '../cart/CartPersonalization';
import EcontDeliveryFields from '../econt/EcontDeliveryFields';
import { DELIVERY_FIELDS, deliveryPayload, emptyDelivery, validateDelivery } from '../econt/econt-delivery';

const CONTACT_METHODS = [
    { value: 'CALL', label: 'Обаждане' },
    { value: 'VIBER', label: 'Viber' },
    { value: 'MESSENGER', label: 'Messenger' },
];

const INITIAL_FORM = {
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    contactMethod: 'CALL',
    delivery: emptyDelivery(),
    deadline: '',
    notes: '',
    substitutionConsent: true,
    privacyAccepted: false,
    website: '',
};

function Icon({ children, size = 16 }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {children}
        </svg>
    );
}

function formatDate(value) {
    const [year, month, day] = value.split('-');
    return `${day}.${month}.${year}`;
}

// Най-малко дни между днес и датата на повода (изработка + доставка).
const MIN_LEAD_DAYS = 10;

// Най-ранната дата на повода – днес + 10 дни, напр. „2026-12-02“ (по часа на клиента).
function minDeadlineDate() {
    const date = new Date();
    date.setDate(date.getDate() + MIN_LEAD_DAYS);

    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

function validate(form) {
    const errors = {};

    if (form.customerName.trim().length < 2) {
        errors.customerName = 'Въведете име и фамилия.';
    }

    // 0 + 9 цифри (10 общо) или +359 + 9 цифри.
    if (!/^(?:0|\+359)\d{9}$/.test(form.customerPhone.replace(/[\s()-]/g, ''))) {
        errors.customerPhone = 'Въведете телефон с 10 цифри, напр. 0888 123 456.';
    }

    if (form.customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail.trim())) {
        errors.customerEmail = 'Въведете валиден имейл.';
    }

    Object.assign(errors, validateDelivery(form.delivery));

    // Датата е по желание, но ако е избрана – поне 10 дни напред.
    if (form.deadline && form.deadline < minDeadlineDate()) {
        errors.deadline = `Изберете ${formatDate(minDeadlineDate())} или по-късна дата.`;
    }

    if (!form.privacyAccepted) {
        errors.privacyAccepted = 'Трябва да приемете политиката за поверителност.';
    }

    return errors;
}

function OrderSummary({ items, photos }) {
    const count = cartCount(items);

    return (
        <aside className="oc-summary" aria-labelledby="oc-summary-title">
            <div className="oc-summary-head">
                <h2 id="oc-summary-title" className="oc-summary-title">Вашата поръчка</h2>
                <span className="oc-summary-count">{productsLabel(count)}</span>
            </div>

            <ul className="oc-summary-items">
                {items.map(item => (
                    <li className="oc-summary-product" key={item.key}>
                        <span className="oc-summary-thumb">
                            {item.image && <img src={item.image} alt="" />}
                            {item.quantity > 1 && <span className="oc-summary-qty">{item.quantity}</span>}
                        </span>
                        <div>
                            <span className="oc-summary-name">{item.name}</span>
                            {item.unavailable && (
                                <span className="oc-summary-unavailable">Вече не се предлага</span>
                            )}
                            <CartPersonalization item={item} photos={photos} compact />
                            {item.price > 0 && (
                                <span className="oc-summary-price">
                                    {item.quantity > 1 && `${item.quantity} × ${formatMoney(item.price)} = `}
                                    {formatMoney(item.price * item.quantity)}
                                </span>
                            )}
                        </div>
                    </li>
                ))}
            </ul>

            <div className="oc-summary-total">
                <span>Общо за продуктите</span>
                <strong>{formatMoney(cartTotal(items))}</strong>
            </div>

            <Link to="/cart" className="oc-summary-edit">
                Промени количката
            </Link>

            <ul className="oc-summary-facts">
                <li>
                    <Icon><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></Icon>
                    Визуализация преди изработка
                </li>
                <li>
                    <Icon><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icon>
                    Изработка до 7 работни дни
                </li>
                <li>
                    <Icon><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" /><circle cx="7" cy="18" r="1.8" /><circle cx="17.5" cy="18" r="1.8" /></Icon>
                    Доставка с Еконт
                </li>
                <li>
                    <Icon><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 10v4M18 10v4" /></Icon>
                    Плащане при получаване
                </li>
            </ul>
        </aside>
    );
}

const DELIVERY_CLASSES = {
    row: 'oc-row',
    field: 'oc-field',
    label: '',
    input: 'oc-input',
    error: 'oc-error',
    optional: 'oc-optional',
};

function Field({ id, label, optional, error, hint, children }) {
    return (
        <div className="oc-field">
            <label htmlFor={id}>
                {label}
                {optional && <span className="oc-optional">по желание</span>}
            </label>
            {children}
            {hint && <p id={`${id}-hint`} className="oc-hint">{hint}</p>}
            {error && <p id={`${id}-error`} className="oc-error">{error}</p>}
        </div>
    );
}

export default function OrderCheckout() {
    const navigate = useNavigate();
    const cart = useCart();
    const { products } = useCatalogProducts();

    const [form, setForm] = useState(INITIAL_FORM);
    const [errors, setErrors] = useState({});
    const [submitError, setSubmitError] = useState('');
    const [isSending, setIsSending] = useState(false);

    const minDeadline = useMemo(() => minDeadlineDate(), []);

    if (!cart.isReady) {
        return <main className="oc-page oc-loading" aria-busy="true" />;
    }

    if (cart.items.length === 0) {
        return (
            <main className="oc-page oc-empty">
                <h1 className="oc-title">Количката е празна</h1>
                <p className="oc-subtitle">Добавете продукт в количката, за да направите поръчка.</p>
                <Link to="/products" className="oc-btn">Към подаръците</Link>
            </main>
        );
    }

    // Цените и имената са от каталога; сървърът така или иначе ги взима от базата.
    const items = withCatalogData(cart.items, products);
    const hasUnavailable = items.some(item => item.unavailable);

    const set = (name) => (event) => {
        const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
        setForm(previous => ({ ...previous, [name]: value }));
        setErrors(previous => ({ ...previous, [name]: undefined }));
    };

    const setDelivery = (patch) => {
        setForm(previous => ({ ...previous, delivery: { ...previous.delivery, ...patch } }));
        setErrors(previous => {
            const next = { ...previous };
            // Смяна на града или начина на доставка изчиства и грешката за офиса.
            Object.keys(patch).forEach(key => delete next[key]);
            if ('type' in patch || 'city' in patch) DELIVERY_FIELDS.forEach(key => delete next[key]);
            return next;
        });
    };

    const inputProps = (name) => ({
        id: `oc-${name}`,
        value: form[name],
        onChange: set(name),
        'aria-invalid': errors[name] ? true : undefined,
        'aria-describedby': errors[name] ? `oc-${name}-error` : undefined,
    });

    const handleSubmit = async (event) => {
        event.preventDefault();
        setSubmitError('');

        const found = validate(form);
        setErrors(found);

        const firstInvalid = Object.keys(found)[0];

        if (firstInvalid) {
            document.getElementById(`oc-${firstInvalid}`)?.focus();
            return;
        }

        if (hasUnavailable) {
            setSubmitError('Някой от продуктите вече не се предлага. Махнете го от количката и опитайте отново.');
            return;
        }

        setIsSending(true);

        try {
            const result = await submitWebsiteOrder(
                {
                    items: items.map(item => ({
                        productId: item.productId,
                        quantity: item.quantity,
                        personalization: Object.fromEntries(
                            item.personalization
                                .filter(entry => entry.type !== 'PHOTO')
                                .map(entry => [entry.fieldId, entry.value])
                        ),
                    })),
                    customerName: form.customerName.trim(),
                    customerPhone: form.customerPhone.trim(),
                    customerEmail: form.customerEmail.trim(),
                    contactMethod: form.contactMethod,
                    delivery: deliveryPayload(form.delivery),
                    deadline: form.deadline,
                    notes: form.notes.trim(),
                    substitutionConsent: form.substitutionConsent,
                    privacyAccepted: form.privacyAccepted,
                    website: form.website,
                    attribution: getAttribution(),
                },
                // Снимките на всеки продукт: photos_<номер на продукта>_<id на полето>.
                items.flatMap((item, index) =>
                    item.personalization.flatMap(entry =>
                        (entry.photos ?? []).map(photo => ({
                            name: `photos_${index}_${entry.fieldId}`,
                            file: cart.photos.get(photo.id),
                        }))
                    )
                ).filter(photo => photo.file)
            );

            trackMeta(
                'Purchase',
                {
                    ...cartParams(items),
                    order_id: `PS-${String(result.number).padStart(4, '0')}`,
                },
                `order-${result.id}`
            );

            navigate('/order/thank-you', {
                replace: true,
                state: {
                    number: result.number,
                    contactMethod: form.contactMethod,
                    itemCount: cartCount(items),
                    productName: items.length === 1 ? items[0].name : null,
                },
            });

            cart.clearCart();
        } catch (err) {
            setSubmitError(err.message);
            setIsSending(false);
        }
    };

    return (
        <main className="oc-page">
            <Link to="/cart" className="oc-back">
                <Icon><path d="M19 12H5M11 6l-6 6 6 6" /></Icon>
                Обратно към количката
            </Link>

            <div className="oc-head">
                <h1 className="oc-title">Завършете поръчката</h1>
                <p className="oc-subtitle">Попълнете данните си – ще се свържем с вас, преди да започнем изработката.</p>
            </div>

            <div className="oc-layout">
                <form className="oc-form" onSubmit={handleSubmit} noValidate>
                    <fieldset className="oc-group">
                        <legend><span className="oc-num">1</span>Данни за контакт</legend>

                        <div className="oc-row">
                            <Field id="oc-customerName" label="Име и фамилия" error={errors.customerName}>
                                <input className="oc-input" autoComplete="name" placeholder="Мария Иванова" maxLength={100} {...inputProps('customerName')} />
                            </Field>
                            <Field id="oc-customerPhone" label="Телефон" error={errors.customerPhone}>
                                <input className="oc-input" type="tel" autoComplete="tel" placeholder="0888 123 456" maxLength={30} {...inputProps('customerPhone')} />
                            </Field>
                        </div>

                        <Field id="oc-customerEmail" label="Имейл" optional error={errors.customerEmail}>
                            <input className="oc-input" type="email" autoComplete="email" placeholder="maria@example.com" maxLength={150} {...inputProps('customerEmail')} />
                        </Field>

                        <div className="oc-field">
                            <span className="oc-label" id="oc-contact-label">Как предпочитате да се свържем с вас?</span>
                            <div className="oc-segs" role="radiogroup" aria-labelledby="oc-contact-label">
                                {CONTACT_METHODS.map(method => (
                                    <label className="oc-seg" key={method.value}>
                                        <input
                                            type="radio"
                                            className="sr-only"
                                            name="contactMethod"
                                            value={method.value}
                                            checked={form.contactMethod === method.value}
                                            onChange={set('contactMethod')}
                                        />
                                        <span>{method.label}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    </fieldset>

                    <fieldset className="oc-group">
                        <legend><span className="oc-num">2</span>Доставка с Еконт</legend>

                        <EcontDeliveryFields
                            idPrefix="oc"
                            value={form.delivery}
                            onChange={setDelivery}
                            errors={errors}
                            classes={DELIVERY_CLASSES}
                        />
                        <p className="oc-hint oc-delivery-note">Доставката се заплаща при получаване.</p>

                        <Field
                            id="oc-deadline"
                            label="Дата на повода"
                            optional
                            error={errors.deadline}
                            hint={`Изработката и доставката отнемат поне ${MIN_LEAD_DAYS} дни, затова най-ранната дата е ${formatDate(minDeadline)}.`}
                        >
                            <input
                                className="oc-input oc-date"
                                type="date"
                                min={minDeadline}
                                {...inputProps('deadline')}
                                aria-describedby={errors.deadline ? 'oc-deadline-hint oc-deadline-error' : 'oc-deadline-hint'}
                            />
                        </Field>

                        <Field id="oc-notes" label="Бележка към поръчката" optional>
                            <textarea className="oc-input oc-area" rows={3} maxLength={1000} placeholder="Нещо, което трябва да знаем" {...inputProps('notes')} />
                        </Field>
                    </fieldset>

                    {/* Скрито поле срещу ботове */}
                    <div className="oc-trap" aria-hidden="true">
                        <label htmlFor="oc-website">Уебсайт</label>
                        <input id="oc-website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} />
                    </div>

                    <div className="oc-consents">
                        <label className="oc-check">
                            <input type="checkbox" checked={form.substitutionConsent} onChange={set('substitutionConsent')} />
                            <span>Ако избран цвят или материал не е наличен, съгласен/на съм да го заменим с най-близкия. Ще ви изпратим снимка преди изпращане.</span>
                        </label>

                        <label className="oc-check">
                            <input
                                id="oc-privacyAccepted"
                                type="checkbox"
                                checked={form.privacyAccepted}
                                onChange={set('privacyAccepted')}
                                aria-invalid={errors.privacyAccepted ? true : undefined}
                                aria-describedby={errors.privacyAccepted ? 'oc-privacyAccepted-error' : undefined}
                            />
                            <span>
                                Съгласен/на съм с <a href="/privacy" target="_blank" rel="noopener noreferrer">Политиката за поверителност</a>.
                                <span className="oc-required" aria-hidden="true"> *</span>
                            </span>
                        </label>
                        {errors.privacyAccepted && (
                            <p id="oc-privacyAccepted-error" className="oc-error">{errors.privacyAccepted}</p>
                        )}
                    </div>

                    <div className="oc-submit">
                        {submitError && <p className="oc-submit-error" role="alert">{submitError}</p>}

                        <button type="submit" className="oc-btn" disabled={isSending}>
                            {isSending ? 'Изпращане…' : 'Изпрати заявката'}
                            {!isSending && <Icon size={18}><path d="M5 12h14M13 6l6 6-6 6" /></Icon>}
                        </button>
                        <p className="oc-submit-note">Плащате с наложен платеж при получаване. Ще се свържем с вас, за да потвърдим детайлите.</p>
                        <p className="oc-secure">
                            <Icon size={14}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Icon>
                            Данните ви се използват само за тази поръчка.
                        </p>
                    </div>
                </form>

                <div className="oc-summary-wrap">
                    <OrderSummary items={items} photos={cart.photos} />
                </div>
            </div>
        </main>
    );
}
