import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getAdminHero, saveAdminHero } from '../../../services/hero';
import HeroBanner from '../../hero/HeroBanner';
import { HERO_LIMITS, HERO_POSITIONS } from '../../hero/hero-content';
import './HeroEditor.css';

const MAX_SLIDES = 8;
const MAX_MB = 15;
const SECONDS = 6;

const POSITIONS = [['TOP', 'Горе'], ['CENTER', 'Център'], ['BOTTOM', 'Долу']];
const SHADES = [['NORMAL', 'Нормален'], ['STRONG', 'По-силен']];
const posName = value => POSITIONS.find(([key]) => key === value)?.[1].toLowerCase() ?? '';

const FIELDS = [
    { key: 'title', label: 'Заглавие', required: true },
    { key: 'script', label: 'Ръкописен ред', hint: 'Показва се с ръкописния шрифт под заглавието. Може да остане празно.' },
    { key: 'lead', label: 'Описание', multiline: true },
    { key: 'button', label: 'Текст на бутона', required: true },
];

let nextKey = 1;

function fromServer(slide) {
    return {
        key: slide.id,
        id: slide.id,
        alt: slide.alt,
        visible: slide.visible,
        posDesktop: slide.posDesktop,
        posMobile: slide.posMobile,
        shade: slide.shade,
        desktop: slide.desktop,
        mobile: slide.mobile,
        newDesktop: null,
        newMobile: null,
        touchedVisible: true,
    };
}

function revokeAll(slides) {
    for (const slide of slides) {
        if (slide.newDesktop) URL.revokeObjectURL(slide.newDesktop.url);
        if (slide.newMobile) URL.revokeObjectURL(slide.newMobile.url);
    }
}

// Снимката за показване: новоизбраната (още незапазена) или запазената.
function imageOf(slide, kind) {
    const fresh = kind === 'desktop' ? slide.newDesktop : slide.newMobile;
    if (fresh) return { localUrl: fresh.url, width: fresh.width, height: fresh.height, name: fresh.file.name };
    return kind === 'desktop' ? slide.desktop : slide.mobile;
}

const hasImages = slide => Boolean(imageOf(slide, 'desktop') && imageOf(slide, 'mobile'));

function thumbSrc(image) {
    if (!image) return null;
    if (image.localUrl) return image.localUrl;
    return image.sources?.[0]?.url ?? null;
}

function readImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => resolve({ file, url, width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Снимката не може да се отвори. Качете JPG, PNG или WebP.'));
        };
        img.src = url;
    });
}

function counter(value, key, required) {
    const limit = HERO_LIMITS[key];
    const over = value.length > limit;
    const empty = required && !value.trim();
    return {
        text: `${value.length} / ${limit}`,
        over,
        bad: over || empty,
        message: empty
            ? 'Това поле е задължително.'
            : `Твърде дълго – най-много ${limit} знака, иначе текстът стига до снимката.`,
    };
}

// Показва hero в истинския му размер (1440 или 390 px), смален до ширината на кутията.
function ScaledPreview({ width, frameWidth, children }) {
    const innerRef = useRef(null);
    const [height, setHeight] = useState(0);

    useLayoutEffect(() => {
        const element = innerRef.current;
        const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    const scale = frameWidth / width;

    return (
        <div className="he-scale" style={{ width: frameWidth, height: height * scale }}>
            <div ref={innerRef} style={{ width, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
                {children}
            </div>
        </div>
    );
}

// Ширината на елемент (ref се дава като функция – елементът се появява след зареждането).
function useElementWidth() {
    const [element, setElement] = useState(null);
    const [width, setWidth] = useState(0);

    useLayoutEffect(() => {
        if (!element) return undefined;
        const observer = new ResizeObserver(() => setWidth(element.clientWidth));
        observer.observe(element);
        return () => observer.disconnect();
    }, [element]);

    return [setElement, width];
}

function Seg({ label, options, value, onChange }) {
    return (
        <div className="he-f">
            <span className="he-l">{label}</span>
            <div className="he-seg" role="group" aria-label={label}>
                {options.map(([key, text]) => (
                    <button
                        key={key}
                        type="button"
                        className={value === key ? 'is-on' : ''}
                        aria-pressed={value === key}
                        onClick={() => onChange(key)}
                    >
                        {text}
                    </button>
                ))}
            </div>
        </div>
    );
}

function Switch({ checked, disabled, onChange, children }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            disabled={disabled}
            className={`he-sw ${checked ? 'is-on' : ''}`}
            onClick={() => onChange(!checked)}
        >
            <span className="he-sw-track"><span className="he-sw-dot" /></span>
            {children}
        </button>
    );
}

const Icon = {
    up: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>,
    down: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>,
    left: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>,
    right: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>,
    trash: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>,
    edit: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></svg>,
    plus: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>,
    upload: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></svg>,
    info: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>,
    ext: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M19 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1h5" /></svg>,
};

// Поле за качване на една снимка (за компютър или за телефон).
function Upload({ slide, kind, error, onPick }) {
    const inputRef = useRef(null);
    const image = imageOf(slide, kind);
    const src = thumbSrc(image);
    const isDesktop = kind === 'desktop';
    const position = HERO_POSITIONS[isDesktop ? slide.posDesktop : slide.posMobile];

    const pick = event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) onPick(file);
    };

    return (
        <div className="he-up">
            <span className="he-l">{isDesktop ? 'За компютър' : 'За телефон'}</span>
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="he-file" onChange={pick} tabIndex={-1} aria-hidden="true" />
            {src ? (
                <>
                    <div className={`he-up-img ${isDesktop ? 'he-up-d' : 'he-up-m'}`}>
                        <img src={src} alt="" style={{ objectPosition: position }} />
                        <button type="button" className="he-up-chg" onClick={() => inputRef.current?.click()}>
                            {isDesktop ? 'Смени снимката' : 'Смени'}
                        </button>
                    </div>
                    <span className="he-up-file">
                        {image.name ? `${image.name} · ` : ''}{image.width} × {image.height}{image.localUrl ? ' · ще се качи при „Запази“' : ''}
                    </span>
                </>
            ) : (
                <button type="button" className={`he-up-empty ${isDesktop ? 'he-up-d' : 'he-up-m'}`} onClick={() => inputRef.current?.click()}>
                    {Icon.upload}
                    {isDesktop ? 'Качи снимка' : 'Качи'}
                    <small>{isDesktop ? 'хоризонтална, 1600 × 900' : 'вертикална, 900 × 1600'}</small>
                </button>
            )}
            {error && <p className="he-hint he-err" role="alert">{error}</p>}
        </div>
    );
}

export default function HeroEditor() {
    const [form, setForm] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [openKey, setOpenKey] = useState(null);
    const [pvKey, setPvKey] = useState(null);
    const [device, setDevice] = useState(() => (window.matchMedia('(max-width: 640px)').matches ? 'mobile' : 'desktop'));
    const [dirty, setDirty] = useState(false);
    const [saved, setSaved] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [fileErrors, setFileErrors] = useState({});
    const [stageRef, stageWidth] = useElementWidth();

    useEffect(() => {
        let cancelled = false;

        getAdminHero()
            .then(data => {
                if (cancelled) return;
                setForm({ title: data.title, script: data.script, lead: data.lead, button: data.button, slides: data.slides.map(fromServer) });
                setPvKey(data.slides[0]?.id ?? null);
            })
            .catch(error => !cancelled && setLoadError(error.message));

        return () => {
            cancelled = true;
        };
    }, []);

    // Предупреждение при затваряне с незапазени промени.
    useEffect(() => {
        if (!dirty) return undefined;
        const warn = event => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    if (loadError) {
        return <main className="he-page"><p className="he-msg he-msg--err" role="alert">{loadError}</p></main>;
    }
    if (!form) {
        return <main className="he-page"><p className="he-muted">Зареждане…</p></main>;
    }

    const change = patch => {
        setForm(current => ({ ...current, ...patch }));
        setDirty(true);
        setSaved(false);
        setSaveError('');
    };

    const changeSlide = (key, patch) => {
        change({ slides: form.slides.map(slide => (slide.key === key ? { ...slide, ...patch } : slide)) });
    };

    const move = (key, dir) => {
        const list = form.slides.slice();
        const i = list.findIndex(slide => slide.key === key);
        const j = i + dir;
        if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        change({ slides: list });
    };

    const remove = key => {
        const slide = form.slides.find(item => item.key === key);
        revokeAll([slide]);
        const slides = form.slides.filter(item => item.key !== key);
        change({ slides });
        if (openKey === key) setOpenKey(null);
        if (pvKey === key) setPvKey(slides[0]?.key ?? null);
    };

    const add = () => {
        const key = `new-${nextKey++}`;
        change({
            slides: form.slides.concat([{
                key,
                id: key,
                alt: '',
                visible: false,
                posDesktop: 'CENTER',
                posMobile: 'TOP',
                shade: 'NORMAL',
                desktop: null,
                mobile: null,
                newDesktop: null,
                newMobile: null,
                touchedVisible: false,
            }]),
        });
        setOpenKey(key);
        setPvKey(key);
    };

    const pickFile = async (slide, kind, file) => {
        const errorKey = `${slide.key}-${kind}`;
        const fail = message => setFileErrors(current => ({ ...current, [errorKey]: message }));

        if (file.size > MAX_MB * 1024 * 1024) return fail(`Снимката е твърде голяма (до ${MAX_MB} MB).`);

        let picked;
        try {
            picked = await readImage(file);
        } catch (error) {
            return fail(error.message);
        }

        const landscape = picked.width > picked.height;
        if (kind === 'desktop' && !landscape) {
            URL.revokeObjectURL(picked.url);
            return fail('Снимката за компютър трябва да е хоризонтална.');
        }
        if (kind === 'mobile' && landscape) {
            URL.revokeObjectURL(picked.url);
            return fail('Снимката за телефон трябва да е вертикална.');
        }

        setFileErrors(current => ({ ...current, [errorKey]: '' }));
        setForm(current => ({
            ...current,
            slides: current.slides.map(item => {
                if (item.key !== slide.key) return item;
                const old = kind === 'desktop' ? item.newDesktop : item.newMobile;
                if (old) URL.revokeObjectURL(old.url);
                const next = { ...item, [kind === 'desktop' ? 'newDesktop' : 'newMobile']: picked };
                // Нова снимка с двата размера се включва сама, докато не я изключиш.
                if (!item.touchedVisible && hasImages(next)) next.visible = true;
                return next;
            }),
        }));
        setPvKey(slide.key);
        setDirty(true);
        setSaved(false);
        return undefined;
    };

    const counters = Object.fromEntries(FIELDS.map(field => [field.key, counter(form[field.key], field.key, field.required)]));
    const invalid = Object.values(counters).some(c => c.bad);

    const save = async () => {
        setSaving(true);
        setSaveError('');

        const files = {};
        const slides = form.slides.map((slide, i) => {
            const item = {
                id: slide.id,
                alt: slide.alt,
                visible: slide.visible && hasImages(slide),
                posDesktop: slide.posDesktop,
                posMobile: slide.posMobile,
                shade: slide.shade,
            };
            if (slide.newDesktop) {
                item.desktopFile = `f${i}-d`;
                files[item.desktopFile] = slide.newDesktop.file;
            }
            if (slide.newMobile) {
                item.mobileFile = `f${i}-m`;
                files[item.mobileFile] = slide.newMobile.file;
            }
            return item;
        });

        try {
            const data = await saveAdminHero({ title: form.title, script: form.script, lead: form.lead, button: form.button, slides }, files);
            const keys = form.slides.map(slide => slide.key);
            revokeAll(form.slides);

            const next = data.slides.map(fromServer);
            setForm({ title: data.title, script: data.script, lead: data.lead, button: data.button, slides: next });
            // Новите слайдове получават истинско id – прегледът и отвореният слайд остават същите.
            const mapKey = key => (key && keys.includes(key) ? next[keys.indexOf(key)]?.key ?? null : key);
            setOpenKey(mapKey(openKey));
            setPvKey(mapKey(pvKey) ?? next[0]?.key ?? null);
            setDirty(false);
            setSaved(true);
            try {
                localStorage.removeItem('hero-v1');
            } catch {
                // няма значение
            }
        } catch (error) {
            setSaveError(error.message);
        } finally {
            setSaving(false);
        }
    };

    // Прегледът
    const shown = form.slides.filter(slide => slide.visible && hasImages(slide));
    const current = form.slides.find(slide => slide.key === pvKey) ?? shown[0] ?? form.slides[0] ?? null;
    const shownIndex = current ? shown.findIndex(slide => slide.key === current.key) : -1;
    const toBanner = slide => ({
        id: slide.key,
        alt: slide.alt,
        desktop: imageOf(slide, 'desktop'),
        mobile: imageOf(slide, 'mobile'),
        posDesktop: slide.posDesktop,
        posMobile: slide.posMobile,
        shade: slide.shade,
    });
    const pvSlides = current ? (shownIndex >= 0 ? shown : [current]).map(toBanner) : [];
    const cycle = dir => {
        if (!form.slides.length) return;
        const i = form.slides.findIndex(slide => slide.key === current?.key);
        setPvKey(form.slides[(i + dir + form.slides.length) % form.slides.length].key);
    };

    const visibleCount = shown.length;
    const slidesSub = visibleCount === 0
        ? 'Няма снимка за показване – ще остане сегашната снимка на сайта.'
        : visibleCount === 1
            ? `1 от ${form.slides.length} се показва · с една снимка не се сменя`
            : `${visibleCount} от ${form.slides.length} се показват · сменят се през ${SECONDS} сек.`;

    const status = saving ? 'Запазване…' : dirty ? 'Има незапазени промени' : saved ? 'Запазено' : 'Всичко е запазено';
    const statusEl = (
        <span className={`he-status ${dirty && !saving ? 'is-dirty' : ''}`} aria-live="polite">
            <span className="he-status-dot" />{status}
        </span>
    );
    const saveButton = (label) => (
        <button type="button" className="he-btn-p" disabled={invalid || !dirty || saving} onClick={save}>{label}</button>
    );

    const phoneInner = stageWidth && stageWidth < 260 ? stageWidth - 24 : 174;

    return (
        <main className="he-page">
            <div className="he-head">
                <div>
                    <h1>Hero на началната страница</h1>
                    <p className="he-muted">Снимките се сменят една след друга. Текстът и бутонът са общи за всички снимки.</p>
                </div>
                <div className="he-actions">
                    {statusEl}
                    <a className="he-btn-g" href="/" target="_blank" rel="noopener noreferrer">{Icon.ext}Виж в сайта</a>
                    {saveButton('Запази промените')}
                </div>
            </div>

            {saveError && <p className="he-msg he-msg--err" role="alert">{saveError}</p>}

            <div className="he-grid">
                <section className="he-card he-sec he-text" aria-labelledby="he-t-text">
                    <div>
                        <h2 id="he-t-text">Текст</h2>
                        <p className="he-muted">Показва се върху всички снимки.</p>
                    </div>
                    {FIELDS.map(field => {
                        const c = counters[field.key];
                        const id = `he-f-${field.key}`;
                        const props = {
                            id,
                            className: `he-inp ${c.bad ? 'is-bad' : ''} ${field.key === 'script' ? 'he-inp-script' : ''}`,
                            value: form[field.key],
                            onChange: event => change({ [field.key]: event.target.value }),
                            'aria-invalid': c.bad,
                            'aria-describedby': `${id}-c`,
                        };
                        return (
                            <div className="he-f" key={field.key}>
                                <div className="he-f-top">
                                    <label className="he-l" htmlFor={id}>{field.label}</label>
                                    <span id={`${id}-c`} className={`he-cnt ${c.over ? 'is-over' : ''}`}>{c.text}</span>
                                </div>
                                {field.multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
                                {c.bad && <p className="he-hint he-err">{c.message}</p>}
                                {field.hint && <p className="he-hint">{field.hint}</p>}
                            </div>
                        );
                    })}
                </section>

                <section className="he-card he-pv" aria-labelledby="he-t-pv">
                    <div className="he-pv-head">
                        <h2 id="he-t-pv">Преглед</h2>
                        <div className="he-seg" role="group" aria-label="Устройство">
                            {[['desktop', 'Компютър'], ['mobile', 'Телефон']].map(([key, label]) => (
                                <button key={key} type="button" className={device === key ? 'is-on' : ''} aria-pressed={device === key} onClick={() => setDevice(key)}>
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="he-stage" ref={stageRef}>
                        {stageWidth > 0 && (
                            <div className={device === 'mobile' ? 'he-phone' : 'he-desk'} aria-hidden="true" inert>
                                <ScaledPreview width={device === 'mobile' ? 390 : 1440} frameWidth={device === 'mobile' ? phoneInner : stageWidth - 32}>
                                    <HeroBanner
                                        content={form}
                                        slides={pvSlides}
                                        device={device}
                                        preview
                                        index={Math.max(0, shownIndex)}
                                    />
                                </ScaledPreview>
                            </div>
                        )}
                    </div>
                    <div className="he-pv-nav">
                        <span>
                            {!current ? 'Няма снимки' : shownIndex >= 0 ? `Снимка ${shownIndex + 1} от ${shown.length}` : (current.alt || 'Нова снимка')}
                            {current && shownIndex < 0 && <span className="he-off"> · не се показва в сайта</span>}
                        </span>
                        <span className="he-pv-btns">
                            <button type="button" className="he-icon" aria-label="Предишна снимка" onClick={() => cycle(-1)}>{Icon.left}</button>
                            <button type="button" className="he-icon" aria-label="Следваща снимка" onClick={() => cycle(1)}>{Icon.right}</button>
                        </span>
                    </div>
                    <p className="he-hint">Промените се виждат тук веднага, а в сайта – след „Запази“.</p>
                </section>

                <section className="he-card he-sec he-slides" aria-labelledby="he-t-slides">
                    <div className="he-sec-head">
                        <div>
                            <h2 id="he-t-slides">Снимки</h2>
                            <p className="he-muted">{slidesSub}</p>
                        </div>
                        <button type="button" className="he-add" onClick={add} disabled={form.slides.length >= MAX_SLIDES}>{Icon.plus}Добави снимка</button>
                    </div>
                    <div className="he-rule">{Icon.info}<p><b>За компютър</b> хоризонтална, 1600 × 900, и <b>за телефон</b> вертикална, 900 × 1600. JPG или PNG до {MAX_MB} MB.</p></div>

                    {form.slides.length === 0 && <p className="he-empty">Още няма снимки. На сайта е сегашната снимка, докато не добавиш поне една.</p>}

                    <div className="he-list">
                        {form.slides.map((slide, i) => {
                            const open = openKey === slide.key;
                            const images = hasImages(slide);
                            const on = slide.visible && images;
                            const desktop = imageOf(slide, 'desktop');
                            const mobile = imageOf(slide, 'mobile');
                            const toggleOpen = () => {
                                setOpenKey(open ? null : slide.key);
                                setPvKey(slide.key);
                            };
                            const ord = (
                                <div className="he-ord">
                                    <button type="button" className="he-icon" aria-label="Премести нагоре" disabled={i === 0} onClick={() => move(slide.key, -1)}>{Icon.up}</button>
                                    <button type="button" className="he-icon" aria-label="Премести надолу" disabled={i === form.slides.length - 1} onClick={() => move(slide.key, 1)}>{Icon.down}</button>
                                </div>
                            );
                            const removeBtn = (
                                <button type="button" className="he-icon he-del" aria-label="Изтрий снимката" onClick={() => remove(slide.key)}>{Icon.trash}</button>
                            );
                            const visibleSwitch = (
                                <Switch
                                    checked={on}
                                    disabled={!images}
                                    onChange={value => changeSlide(slide.key, { visible: value, touchedVisible: true })}
                                >
                                    Показва се
                                </Switch>
                            );

                            return (
                                <div key={slide.key} className={`he-item ${open ? 'is-open' : ''} ${on ? '' : 'is-off'}`}>
                                    <div className="he-row">
                                        <div className="he-row-ord">{ord}</div>
                                        <button type="button" className="he-row-head" aria-expanded={open} onClick={toggleOpen}>
                                            <span className="he-thumbs" aria-hidden="true">
                                                {thumbSrc(desktop)
                                                    ? <img className="he-th he-th-d" src={thumbSrc(desktop)} alt="" style={{ objectPosition: HERO_POSITIONS[slide.posDesktop] }} />
                                                    : <span className="he-th he-th-d he-th-empty" />}
                                                {thumbSrc(mobile)
                                                    ? <img className="he-th he-th-m" src={thumbSrc(mobile)} alt="" style={{ objectPosition: HERO_POSITIONS[slide.posMobile] }} />
                                                    : <span className="he-th he-th-m he-th-empty" />}
                                            </span>
                                            <span className="he-info">
                                                <span className="he-name">{slide.alt || (images ? 'Снимка без описание' : 'Нова снимка')}</span>
                                                <span className="he-meta">
                                                    {images
                                                        ? `Компютър: ${posName(slide.posDesktop)} · Телефон: ${posName(slide.posMobile)} · Преход: ${slide.shade === 'STRONG' ? 'по-силен' : 'нормален'}`
                                                        : 'Качи снимка за компютър и за телефон.'}
                                                </span>
                                                {!on && <span className="he-tag">{images ? 'Скрита – не се показва в сайта' : 'Ще може да се покаже, щом качиш двете снимки'}</span>}
                                            </span>
                                            <span className={`he-chev ${open ? 'is-open' : ''}`} aria-hidden="true">{Icon.down}</span>
                                        </button>
                                        <div className="he-tools">
                                            {visibleSwitch}
                                            <button type="button" className={`he-edit ${open ? 'is-on' : ''}`} aria-expanded={open} onClick={toggleOpen}>
                                                {Icon.edit}{open ? 'Затвори' : 'Редактирай'}
                                            </button>
                                            <span className="he-sp" />
                                            <div className="he-tools-ord">{ord}</div>
                                            {removeBtn}
                                        </div>
                                    </div>

                                    {open && (
                                        <div className="he-ed">
                                            <div className="he-ups">
                                                <Upload slide={slide} kind="desktop" error={fileErrors[`${slide.key}-desktop`]} onPick={file => pickFile(slide, 'desktop', file)} />
                                                <Upload slide={slide} kind="mobile" error={fileErrors[`${slide.key}-mobile`]} onPick={file => pickFile(slide, 'mobile', file)} />
                                            </div>
                                            <div className="he-f">
                                                <label className="he-l" htmlFor={`he-alt-${slide.key}`}>Описание на снимката</label>
                                                <input
                                                    id={`he-alt-${slide.key}`}
                                                    className="he-inp"
                                                    value={slide.alt}
                                                    maxLength={150}
                                                    placeholder="Напр. букет с лилии и козметика"
                                                    onChange={event => changeSlide(slide.key, { alt: event.target.value })}
                                                />
                                                <p className="he-hint">Не се вижда на сайта – чете се от Google и от незрящи. Ползва се и за името в този списък.</p>
                                            </div>
                                            <div className="he-opts">
                                                <Seg label="Позиция на компютър" options={POSITIONS} value={slide.posDesktop} onChange={value => changeSlide(slide.key, { posDesktop: value })} />
                                                <Seg label="Позиция на телефон" options={POSITIONS} value={slide.posMobile} onChange={value => changeSlide(slide.key, { posMobile: value })} />
                                                <Seg label="Преход зад текста" options={SHADES} value={slide.shade} onChange={value => changeSlide(slide.key, { shade: value })} />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>
            </div>

            <div className="he-savebar">
                {statusEl}
                {saveButton('Запази')}
            </div>
        </main>
    );
}
