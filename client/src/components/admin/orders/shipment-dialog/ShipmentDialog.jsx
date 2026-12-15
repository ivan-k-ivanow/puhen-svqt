import { useEffect, useRef, useState } from 'react';
import EcontDeliveryFields from '../../../econt/EcontDeliveryFields';
import {
    DELIVERY_FIELDS,
    deliveryFromDetails,
    deliveryPayload,
    validateDelivery,
} from '../../../econt/econt-delivery';
import { calculateShipment, createShipment, getEcontSettings } from '../../../../services/orders';
import { formatMoney, formatOrderNumber } from '../../../../utils/orders';
import { productCode } from '../../../../utils/catalog';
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

function remembered() {
    try {
        const saved = JSON.parse(localStorage.getItem(MEMORY_KEY) || '{}');
        return {
            size: SIZES.some(size => size.value === saved.size) ? saved.size : 'S60',
            weight: WEIGHTS.some(weight => weight.value === saved.weight) ? saved.weight : 1,
            agreement: typeof saved.agreement === 'string' ? saved.agreement : '',
        };
    } catch {
        return { size: 'S60', weight: 1, agreement: '' };
    }
}

function remember(values) {
    try {
        localStorage.setItem(MEMORY_KEY, JSON.stringify(values));
    } catch {
        // Не е важно.
    }
}

let rowId = 0;

// Ред от описа за касовия бон. № на артикул – номерът на продукта (PS-007).
// Тегло – за един брой, както в e-Econt; празно = теглото на пратката, разделено на всички бройки.
function itemRow(description = '', count = '1', price = '', inventoryNum = '') {
    rowId += 1;
    return { key: `row-${rowId}`, inventoryNum, description, weight: '', count, price };
}

function initialForm(order) {
    const parcel = remembered();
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
        // Наложен платеж: опис на продуктите (излиза на касовия бон) и споразумение за изплащане.
        cod: cashOnDelivery,
        items: order.items.map(item => itemRow(
            String(item.name ?? '').slice(0, 150),
            String(item.quantity ?? 1),
            String(Number(item.unitPrice) || 0),
            productCode(item.product?.code)
        )),
        cdAgreement: '',
        payer: 'RECEIVER',
        smsNotification: true,
        description: order.items.map(item => item.name).join(', ').slice(0, 150),
    };
}

function toNumber(value) {
    return Number(String(value).replace(',', '.'));
}

function rowProblem(row) {
    if (!row.inventoryNum.trim()) return 'Въведете № на артикул на всеки ред.';
    if (row.description.trim().length < 2) return 'Въведете описание на всеки ред.';
    if (String(row.weight).trim() !== '' && !(toNumber(row.weight) > 0)) return 'Теглото трябва да е над 0 кг.';
    if (!(Number.isInteger(toNumber(row.count)) && toNumber(row.count) >= 1)) return 'Броят трябва да е цяло число, поне 1.';
    if (!(toNumber(row.price) >= 0) || String(row.price).trim() === '') return 'Въведете цена на всеки ред.';
    return null;
}

function parcelWeight(form) {
    return form.weight === 'OVER' ? toNumber(form.exactWeight) || 0 : form.weight;
}

// Тегло на един брой, ако не е въведено: теглото на пратката, разделено на всички бройки.
// Еконт го умножава по броя („Ед. тегло“), така сборът в описа е колкото пратката.
function autoWeight(form) {
    const units = form.items.reduce((sum, item) => sum + (toNumber(item.count) || 0), 0);
    const share = units > 0 ? parcelWeight(form) / units : 0;
    return Math.max(0.01, Math.round(share * 100) / 100);
}

function rowWeight(form, row) {
    return String(row.weight).trim() !== '' ? toNumber(row.weight) : autoWeight(form);
}

function itemsTotal(items) {
    return Math.round(items.reduce((sum, row) => sum + (toNumber(row.count) || 0) * (toNumber(row.price) || 0), 0) * 100) / 100;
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

    if (form.cod) {
        const problem = form.items.length === 0
            ? 'Добавете поне един ред в описа.'
            : form.items.map(rowProblem).find(Boolean);

        if (problem) {
            errors.items = problem;
        } else if (!(itemsTotal(form.items) > 0)) {
            errors.items = 'Сумата на наложения платеж трябва да е над 0.';
        }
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
        weight: parcelWeight(form),
        packCount: toNumber(form.packCount),
        cod: form.cod,
        items: form.cod
            ? form.items.map(row => ({
                inventoryNum: row.inventoryNum.trim(),
                description: row.description.trim(),
                weight: rowWeight(form, row),
                count: toNumber(row.count),
                price: toNumber(row.price),
            }))
            : [],
        cdAgreement: form.cod ? form.cdAgreement || null : null,
        payer: form.payer,
        smsNotification: form.smsNotification,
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
    const [settings, setSettings] = useState(null);
    const [quote, setQuote] = useState({ status: 'idle' });
    const [isCreating, setIsCreating] = useState(false);
    const [createError, setCreateError] = useState('');

    const boxRef = useRef(null);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        getEcontSettings()
            .then(data => {
                setSettings(data);

                // Споразумението: последно избраното, иначе това по подразбиране.
                const saved = remembered().agreement;
                const known = data.agreements.some(item => item.num === saved);
                setForm(previous => (previous.cdAgreement
                    ? previous
                    : { ...previous, cdAgreement: known ? saved : data.defaultAgreement }));
            })
            .catch(() => setSettings(null));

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
            remember({ size: form.size, weight: form.weight, agreement: form.cdAgreement || remembered().agreement });
            onCreated(updated);
        } catch (error) {
            setCreateError(error.message);
        } finally {
            setIsCreating(false);
        }
    };

    const cdAmount = form.cod ? itemsTotal(form.items) : 0;
    const environment = settings?.environment;

    const setItem = (key, field, value) => {
        set('items', form.items.map(row => (row.key === key ? { ...row, [field]: value } : row)));
    };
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

                        <div className="sd-field">
                            <label className="sd-check">
                                <input type="checkbox" checked={form.smsNotification} aria-describedby="sd-sms-hint"
                                    onChange={event => set('smsNotification', event.target.checked)} />
                                <span>SMS известие до получателя</span>
                            </label>
                            <p id="sd-sms-hint" className="sd-hint">Еконт известява получателя със SMS за пратката. Таксата за услугата е включена в цената на доставката.</p>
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

                        <div className="sd-row">
                            <div className="sd-field">
                                <label className="sd-label" htmlFor="sd-packCount">Брой пакети</label>
                                <input id="sd-packCount" className="orders-input" inputMode="numeric" value={form.packCount}
                                    aria-invalid={invalid('packCount')} aria-describedby={describedBy('packCount')}
                                    onChange={event => set('packCount', event.target.value)} />
                                {errorText('packCount')}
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

                    <section className="sd-section">
                        <h3 className="sd-section-title">Наложен платеж</h3>

                        <label className="sd-check">
                            <input type="checkbox" checked={form.cod} onChange={event => set('cod', event.target.checked)} />
                            <span>Клиентът плаща продуктите при получаване</span>
                        </label>

                        {form.cod && (
                            <>
                                {settings?.agreements?.length > 0 && (
                                    <div className="sd-field">
                                        <label className="sd-label" htmlFor="sd-cdAgreement">Споразумение за наложен платеж</label>
                                        <select id="sd-cdAgreement" className="orders-input" value={form.cdAgreement}
                                            onChange={event => set('cdAgreement', event.target.value)}>
                                            {settings.agreements.map(agreement => (
                                                <option key={agreement.num} value={agreement.num}>{agreement.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                {settings && settings.agreements.length === 0 && (
                                    <p className="sd-note">
                                        {settings.profileError
                                            ? `Споразуменията от Еконт не се заредиха (${settings.profileError}).`
                                            : 'В профила ви в Еконт няма споразумения за наложен платеж.'}
                                        {' '}Ще се ползва това по подразбиране.
                                    </p>
                                )}

                                <div className="sd-field">
                                    <span className="sd-label" id="sd-items-label">Опис за касовия бон</span>
                                    <p className="sd-hint">
                                        Еконт издава касовия бон на клиента от ваше име по този опис.
                                        Теглото е за един брой. Ако е празно, теглото на пратката се разделя поравно на всички бройки.
                                    </p>

                                    <div className="sd-items" role="group" aria-labelledby="sd-items-label" aria-describedby={describedBy('items')}>
                                        <div className="sd-items-head" aria-hidden="true">
                                            <span>№ артикул</span>
                                            <span>Описание</span>
                                            <span>Тегло/бр. (кг)</span>
                                            <span>Брой</span>
                                            <span>Цена/бр. (€)</span>
                                            <span className="sd-items-sum">Сума</span>
                                            <span />
                                        </div>

                                        {form.items.map((row, index) => {
                                            const bad = Boolean(errors.items) && Boolean(rowProblem(row));
                                            const autoText = String(autoWeight(form)).replace('.', ',');
                                            return (
                                                <div className="sd-item" key={row.key}>
                                                    <label className="sd-cell sd-cell--num">
                                                        <span className="sd-cell-label">№ артикул</span>
                                                        <input className="orders-input" maxLength={50} value={row.inventoryNum} placeholder="№ артикул"
                                                            aria-label={`Ред ${index + 1}: № на артикул`} aria-invalid={bad || undefined}
                                                            onChange={event => setItem(row.key, 'inventoryNum', event.target.value)} />
                                                    </label>
                                                    <label className="sd-cell sd-cell--desc">
                                                        <span className="sd-cell-label">Описание</span>
                                                        <input className="orders-input" maxLength={150} value={row.description} placeholder="Описание"
                                                            aria-label={`Ред ${index + 1}: описание`} aria-invalid={bad || undefined}
                                                            onChange={event => setItem(row.key, 'description', event.target.value)} />
                                                    </label>
                                                    <label className="sd-cell sd-cell--weight">
                                                        <span className="sd-cell-label">Тегло/бр. (кг)</span>
                                                        <input className="orders-input" inputMode="decimal" value={row.weight} placeholder={autoText}
                                                            aria-label={`Ред ${index + 1}: тегло на брой в кг (празно = ${autoText})`} aria-invalid={bad || undefined}
                                                            onChange={event => setItem(row.key, 'weight', event.target.value)} />
                                                    </label>
                                                    <label className="sd-cell sd-cell--count">
                                                        <span className="sd-cell-label">Брой</span>
                                                        <input className="orders-input" inputMode="numeric" value={row.count} placeholder="Брой"
                                                            aria-label={`Ред ${index + 1}: брой`} aria-invalid={bad || undefined}
                                                            onChange={event => setItem(row.key, 'count', event.target.value)} />
                                                    </label>
                                                    <label className="sd-cell sd-cell--price">
                                                        <span className="sd-cell-label">Цена/бр. (€)</span>
                                                        <input className="orders-input" inputMode="decimal" value={row.price} placeholder="Цена/бр."
                                                            aria-label={`Ред ${index + 1}: цена за брой`} aria-invalid={bad || undefined}
                                                            onChange={event => setItem(row.key, 'price', event.target.value)} />
                                                    </label>
                                                    <span className="sd-items-sum sd-cell--sum">
                                                        {formatMoney((toNumber(row.count) || 0) * (toNumber(row.price) || 0))}
                                                    </span>
                                                    <button type="button" className="sd-item-remove sd-cell--remove" aria-label={`Махни ред ${index + 1}`}
                                                        onClick={() => set('items', form.items.filter(item => item.key !== row.key))}>
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <button type="button" className="orders-text-btn sd-add-row"
                                        onClick={() => set('items', [...form.items, itemRow()])}>
                                        + Добави ред
                                    </button>
                                    {errorText('items')}
                                </div>
                            </>
                        )}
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
