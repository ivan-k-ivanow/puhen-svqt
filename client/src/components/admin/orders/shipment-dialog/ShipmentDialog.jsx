import { useEffect, useRef, useState } from 'react';
import EcontDeliveryFields from '../../../econt/EcontDeliveryFields';
import {
    DELIVERY_FIELDS,
    deliveryFromDetails,
    deliveryPayload,
    validateDelivery,
} from '../../../econt/econt-delivery';
import { calculateShipment, createShipment, getEcontEnvironment } from '../../../../services/orders';
import { formatMoney, formatOrderNumber } from '../../../../utils/orders';
import './ShipmentDialog.css';

// Както в e-Econt.
const SIZES = [
    { value: 'S60', label: 'До 60 × 44 × 37 см' },
    { value: 'S90', label: 'До 90 × 90 × 90 см' },
    { value: 'CUSTOM', label: 'Друг размер' },
];

const WEIGHTS = [
    { value: 1, label: 'до 1 кг' },
    { value: 2, label: '1–2 кг' },
    { value: 5, label: '2–5 кг' },
    { value: 10, label: '5–10 кг' },
    { value: 15, label: '10–15 кг' },
    { value: 20, label: '15–20 кг' },
    { value: 'OVER', label: 'над 20 кг' },
];

// Последно избраните размер и тегло – за следващата товарителница.
const MEMORY_KEY = 'puhen-svqt-econt-parcel';

function rememberedParcel() {
    try {
        const saved = JSON.parse(localStorage.getItem(MEMORY_KEY) || '{}');
        return {
            size: SIZES.some(size => size.value === saved.size) ? saved.size : 'S60',
            weight: WEIGHTS.some(weight => weight.value === saved.weight) ? saved.weight : 1,
        };
    } catch {
        return { size: 'S60', weight: 1 };
    }
}

function rememberParcel(size, weight) {
    try {
        localStorage.setItem(MEMORY_KEY, JSON.stringify({ size, weight }));
    } catch {
        // Не е важно.
    }
}

function initialForm(order) {
    const parcel = rememberedParcel();
    const cashOnDelivery = order.paymentMethod === 'CASH_ON_DELIVERY' && !order.isPaid;

    return {
        delivery: deliveryFromDetails(order.deliveryDetails),
        receiverName: order.customerName ?? '',
        receiverPhone: order.customerPhone ?? '',
        size: parcel.size,
        dimensions: { l: '', w: '', h: '' },
        weight: parcel.weight,
        exactWeight: '',
        packCount: '1',
        cdAmount: cashOnDelivery ? String(Number(order.total) || 0) : '0',
        payer: 'RECEIVER',
        description: order.items.map(item => item.name).join(', ').slice(0, 150),
    };
}

function toNumber(value) {
    return Number(String(value).replace(',', '.'));
}

function validate(form) {
    const errors = validateDelivery(form.delivery);

    if (form.receiverName.trim().length < 2) {
        errors.receiverName = 'Въведете името на получателя.';
    }

    if (!/^(?:0|\+359)\d{9}$/.test(form.receiverPhone.replace(/[\s()-]/g, ''))) {
        errors.receiverPhone = 'Телефон с 10 цифри, напр. 0888 123 456.';
    }

    if (form.size === 'CUSTOM' && ['l', 'w', 'h'].some(key => !(toNumber(form.dimensions[key]) > 0))) {
        errors.dimensions = 'Въведете дължина, ширина и височина в см.';
    }

    if (form.weight === 'OVER' && !(toNumber(form.exactWeight) > 20)) {
        errors.exactWeight = 'Въведете теглото в кг (над 20).';
    }

    if (!(Number.isInteger(toNumber(form.packCount)) && toNumber(form.packCount) >= 1)) {
        errors.packCount = 'Поне 1 пакет.';
    }

    if (!(toNumber(form.cdAmount) >= 0)) {
        errors.cdAmount = 'Въведете сума (0 = без наложен платеж).';
    }

    if (form.description.trim().length < 2) {
        errors.description = 'Въведете описание.';
    }

    return errors;
}

function payload(form) {
    return {
        delivery: deliveryPayload(form.delivery),
        receiverName: form.receiverName.trim(),
        receiverPhone: form.receiverPhone.trim(),
        size: form.size,
        dimensions: form.size === 'CUSTOM'
            ? { l: toNumber(form.dimensions.l), w: toNumber(form.dimensions.w), h: toNumber(form.dimensions.h) }
            : null,
        weight: form.weight === 'OVER' ? toNumber(form.exactWeight) : form.weight,
        packCount: toNumber(form.packCount),
        cdAmount: toNumber(form.cdAmount),
        payer: form.payer,
        description: form.description.trim(),
    };
}

const DELIVERY_CLASSES = {
    row: 'sd-row',
    field: 'sd-field',
    label: 'sd-label',
    input: 'orders-input',
    error: 'sd-error',
    optional: 'sd-optional',
};

// Прозорецът „Създай товарителница“ – попълнен от поръчката, цената идва от Еконт.
export default function ShipmentDialog({ order, onClose, onCreated }) {
    const [form, setForm] = useState(() => initialForm(order));
    const [errors, setErrors] = useState({});
    const [environment, setEnvironment] = useState(null);
    const [quote, setQuote] = useState({ status: 'idle' });
    const [isCreating, setIsCreating] = useState(false);
    const [createError, setCreateError] = useState('');

    const boxRef = useRef(null);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        getEcontEnvironment()
            .then(data => setEnvironment(data.environment))
            .catch(() => setEnvironment(null));

        boxRef.current?.querySelector('input, select, button')?.focus({ preventScroll: true });

        const handleKey = (event) => {
            if (event.key === 'Escape') {
                onCloseRef.current();
            }
        };

        document.addEventListener('keydown', handleKey);
        return () => document.removeEventListener('keydown', handleKey);
    }, []);

    // Цената се смята отново при всяка промяна (с малко закъснение).
    const quoteKey = JSON.stringify(payload(form));
    const isComplete = Object.keys(validate(form)).length === 0;

    useEffect(() => {
        if (!isComplete) {
            return undefined;
        }

        let active = true;
        const timer = setTimeout(() => {
            setQuote({ status: 'loading' });

            calculateShipment(order.id, JSON.parse(quoteKey))
                .then(result => {
                    if (active) setQuote({ status: 'ready', ...result });
                })
                .catch(error => {
                    if (active) setQuote({ status: 'error', message: error.message });
                });
        }, 500);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [quoteKey, isComplete, order.id]);

    const set = (name, value) => {
        setForm(previous => ({ ...previous, [name]: value }));
        setErrors(previous => ({ ...previous, [name]: undefined }));
        setCreateError('');
    };

    const setDelivery = (patch) => {
        setForm(previous => ({ ...previous, delivery: { ...previous.delivery, ...patch } }));
        setErrors(previous => {
            const next = { ...previous };
            Object.keys(patch).forEach(key => delete next[key]);
            if ('type' in patch || 'city' in patch) DELIVERY_FIELDS.forEach(key => delete next[key]);
            return next;
        });
        setCreateError('');
    };

    const handleCreate = async () => {
        const found = validate(form);
        setErrors(found);

        if (Object.keys(found).length > 0) {
            boxRef.current?.querySelector('[aria-invalid="true"]')?.focus();
            return;
        }

        setIsCreating(true);
        setCreateError('');

        try {
            const updated = await createShipment(order.id, payload(form));
            rememberParcel(form.size, form.weight);
            onCreated(updated);
        } catch (error) {
            setCreateError(error.message);
        } finally {
            setIsCreating(false);
        }
    };

    const cdAmount = toNumber(form.cdAmount) || 0;
    // Цената е валидна само за попълнените в момента данни.
    const price = isComplete && quote.status === 'ready' ? quote.price : null;
    const customerPays = form.payer === 'RECEIVER' ? cdAmount + (price ?? 0) : cdAmount;
    const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    const legacyAddress = !order.deliveryDetails && order.deliveryAddress;

    const errorText = (name) => errors[name] && <p id={`sd-${name}-error`} className="sd-error">{errors[name]}</p>;
    const invalid = (name) => (errors[name] ? true : undefined);
    const describedBy = (name) => (errors[name] ? `sd-${name}-error` : undefined);

    return (
        <div
            className="sd-backdrop"
            onMouseDown={event => {
                if (event.target === event.currentTarget && !isCreating) onClose();
            }}
        >
            <div ref={boxRef} className="sd-box" role="dialog" aria-modal="true" aria-labelledby="sd-title">
                <div className="sd-head">
                    <div>
                        <h2 id="sd-title" className="sd-title">Създай товарителница</h2>
                        <p className="sd-sub">Поръчка {formatOrderNumber(order.number)} · Еконт</p>
                    </div>
                    <button type="button" className="sd-close" aria-label="Затвори" onClick={onClose} disabled={isCreating}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                </div>

                {environment === 'demo' && (
                    <p className="sd-env sd-env--demo">Тестов сървър на Еконт – товарителницата е на ужким, нищо не се изпраща.</p>
                )}
                {environment === 'production' && isLocal && (
                    <p className="sd-env sd-env--real">Реален акаунт в Еконт – товарителницата ще е истинска.</p>
                )}

                <div className="sd-body">
                    <section className="sd-section">
                        <h3 className="sd-section-title">Получател</h3>
                        <div className="sd-row">
                            <div className="sd-field">
                                <label className="sd-label" htmlFor="sd-receiverName">Име и фамилия</label>
                                <input id="sd-receiverName" className="orders-input" maxLength={100} value={form.receiverName}
                                    aria-invalid={invalid('receiverName')} aria-describedby={describedBy('receiverName')}
                                    onChange={event => set('receiverName', event.target.value)} />
                                {errorText('receiverName')}
                            </div>
                            <div className="sd-field">
                                <label className="sd-label" htmlFor="sd-receiverPhone">Телефон</label>
                                <input id="sd-receiverPhone" className="orders-input" type="tel" maxLength={30} value={form.receiverPhone}
                                    aria-invalid={invalid('receiverPhone')} aria-describedby={describedBy('receiverPhone')}
                                    onChange={event => set('receiverPhone', event.target.value)} />
                                {errorText('receiverPhone')}
                            </div>
                        </div>

                        {legacyAddress && (
                            <p className="sd-note">
                                Адрес от поръчката: <strong>{legacyAddress}</strong> – изберете го от списъка на Еконт.
                            </p>
                        )}

                        <EcontDeliveryFields
                            idPrefix="sd"
                            value={form.delivery}
                            onChange={setDelivery}
                            errors={errors}
                            classes={DELIVERY_CLASSES}
                        />
                    </section>

                    <section className="sd-section">
                        <h3 className="sd-section-title">Пратка</h3>

                        <fieldset className="sd-choice">
                            <legend className="sd-label">Размер</legend>
                            <div className="sd-chips">
                                {SIZES.map(size => (
                                    <label key={size.value} className={`sd-chip ${form.size === size.value ? 'is-on' : ''}`}>
                                        <input type="radio" name="sd-size" value={size.value} checked={form.size === size.value}
                                            onChange={() => set('size', size.value)} />
                                        <span>{size.label}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>

                        {form.size === 'CUSTOM' && (
                            <div className="sd-field">
                                <span className="sd-label" id="sd-dimensions-label">Размери (см)</span>
                                <div className="sd-dims" role="group" aria-labelledby="sd-dimensions-label">
                                    {[['l', 'Дължина'], ['w', 'Ширина'], ['h', 'Височина']].map(([key, label]) => (
                                        <input key={key} className="orders-input" inputMode="decimal" placeholder={label} aria-label={`${label} (см)`}
                                            value={form.dimensions[key]} aria-invalid={invalid('dimensions')} aria-describedby={describedBy('dimensions')}
                                            onChange={event => set('dimensions', { ...form.dimensions, [key]: event.target.value })} />
                                    ))}
                                </div>
                                {errorText('dimensions')}
                            </div>
                        )}

                        <fieldset className="sd-choice">
                            <legend className="sd-label">Тегло</legend>
                            <div className="sd-chips">
                                {WEIGHTS.map(weight => (
                                    <label key={weight.value} className={`sd-chip ${form.weight === weight.value ? 'is-on' : ''}`}>
                                        <input type="radio" name="sd-weight" value={weight.value} checked={form.weight === weight.value}
                                            onChange={() => set('weight', weight.value)} />
                                        <span>{weight.label}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>

                        {form.weight === 'OVER' && (
                            <div className="sd-field sd-field--short">
                                <label className="sd-label" htmlFor="sd-exactWeight">Точно тегло (кг)</label>
                                <input id="sd-exactWeight" className="orders-input" inputMode="decimal" value={form.exactWeight}
                                    aria-invalid={invalid('exactWeight')} aria-describedby={describedBy('exactWeight')}
                                    onChange={event => set('exactWeight', event.target.value)} />
                                {errorText('exactWeight')}
                            </div>
                        )}

                        <div className="sd-row sd-row--3">
                            <div className="sd-field">
                                <label className="sd-label" htmlFor="sd-packCount">Брой пакети</label>
                                <input id="sd-packCount" className="orders-input" inputMode="numeric" value={form.packCount}
                                    aria-invalid={invalid('packCount')} aria-describedby={describedBy('packCount')}
                                    onChange={event => set('packCount', event.target.value)} />
                                {errorText('packCount')}
                            </div>
                            <div className="sd-field">
                                <label className="sd-label" htmlFor="sd-cdAmount">Наложен платеж (€)</label>
                                <input id="sd-cdAmount" className="orders-input" inputMode="decimal" value={form.cdAmount}
                                    aria-invalid={invalid('cdAmount')} aria-describedby={describedBy('cdAmount')}
                                    onChange={event => set('cdAmount', event.target.value)} />
                                {errorText('cdAmount')}
                            </div>
                            <div className="sd-field">
                                <label className="sd-label" htmlFor="sd-payer">Доставката плаща</label>
                                <select id="sd-payer" className="orders-input" value={form.payer} onChange={event => set('payer', event.target.value)}>
                                    <option value="RECEIVER">Получателят</option>
                                    <option value="SENDER">Аз (подателят)</option>
                                </select>
                            </div>
                        </div>

                        <div className="sd-field">
                            <label className="sd-label" htmlFor="sd-description">Описание</label>
                            <input id="sd-description" className="orders-input" maxLength={150} value={form.description}
                                aria-invalid={invalid('description')} aria-describedby={describedBy('description')}
                                onChange={event => set('description', event.target.value)} />
                            {errorText('description')}
                        </div>
                    </section>
                </div>

                <div className="sd-foot">
                    <dl className="sd-sum" aria-live="polite">
                        <div>
                            <dt>Доставка</dt>
                            <dd>
                                {!isComplete && <span className="sd-muted">попълнете данните</span>}
                                {isComplete && quote.status === 'loading' && <span className="sd-muted">изчислява се…</span>}
                                {isComplete && quote.status === 'ready' && formatMoney(quote.price)}
                                {isComplete && quote.status === 'error' && <span className="sd-muted">—</span>}
                            </dd>
                        </div>
                        <div>
                            <dt>Наложен платеж</dt>
                            <dd>{cdAmount > 0 ? formatMoney(cdAmount) : 'без'}</dd>
                        </div>
                        <div className="sd-sum-total">
                            <dt>Клиентът плаща при получаване</dt>
                            <dd>{price === null && form.payer === 'RECEIVER' ? '—' : formatMoney(customerPays)}</dd>
                        </div>
                    </dl>

                    {isComplete && quote.status === 'error' && <p className="sd-alert" role="alert">{quote.message}</p>}
                    {createError && <p className="sd-alert" role="alert">{createError}</p>}

                    <div className="sd-actions">
                        <button type="button" className="orders-btn sd-btn-light" onClick={onClose} disabled={isCreating}>Отказ</button>
                        <button type="button" className="orders-btn" onClick={handleCreate} disabled={isCreating}>
                            {isCreating ? 'Създава се…' : 'Да, създай товарителница'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
