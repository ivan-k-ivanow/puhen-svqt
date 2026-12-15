import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { HERO_POSITIONS, srcOf, srcSetOf } from './hero-content';
import './Hero.css';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function usePrefersReducedMotion() {
    return useSyncExternalStore(
        callback => {
            const media = window.matchMedia(REDUCED_MOTION);
            media.addEventListener('change', callback);
            return () => media.removeEventListener('change', callback);
        },
        () => window.matchMedia(REDUCED_MOTION).matches,
        () => false,
    );
}

function SlideImage({ slide, device, first }) {
    const style = {
        '--hb-pos-d': HERO_POSITIONS[slide.posDesktop] ?? HERO_POSITIONS.CENTER,
        '--hb-pos-m': HERO_POSITIONS[slide.posMobile] ?? HERO_POSITIONS.TOP,
    };
    const common = {
        className: 'hb-img',
        alt: slide.alt || '',
        style,
        draggable: false,
        decoding: 'async',
    };

    // В прегледа на админа: точно снимката за избраното устройство.
    if (device === 'desktop' || device === 'mobile') {
        const image = device === 'desktop' ? slide.desktop : slide.mobile;
        const src = srcOf(image, device === 'desktop' ? 1440 : 1080);
        return src ? <img {...common} src={src} /> : <span className="hb-noimg">Още няма снимка</span>;
    }

    // На сайта: браузърът избира размера; на телефон – вертикалната снимка.
    return (
        <picture>
            {slide.mobile && (
                <source media="(max-width: 640px)" srcSet={srcSetOf(slide.mobile) ?? srcOf(slide.mobile, 1080)} sizes="100vw" />
            )}
            <img
                {...common}
                src={srcOf(slide.desktop, 1440)}
                srcSet={srcSetOf(slide.desktop)}
                sizes="100vw"
                loading="eager"
                fetchPriority={first ? 'high' : 'low'}
            />
        </picture>
    );
}

// Hero с общ текст и снимки, които се сменят.
// device: 'auto' на сайта; 'desktop' / 'mobile' в прегледа на админа (там и index е отвън).
export default function HeroBanner({
    content,
    slides,
    seconds = 6,
    loading = false,
    device = 'auto',
    preview = false,
    index: controlledIndex,
    onIndexChange,
}) {
    const [ownIndex, setOwnIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const [hover, setHover] = useState(false);
    const startX = useRef(null);
    const reducedMotion = usePrefersReducedMotion();

    const count = slides.length;
    const rawIndex = controlledIndex ?? ownIndex;
    const current = count ? ((rawIndex % count) + count) % count : 0;
    const canPlay = !preview && count > 1 && !reducedMotion;

    const go = (next, byHand = true) => {
        const value = ((next % count) + count) % count;
        if (onIndexChange) onIndexChange(value);
        else setOwnIndex(value);
        // Щом човек сам смени снимката, автоматичната смяна спира.
        if (byHand) setPaused(true);
    };

    useEffect(() => {
        if (!canPlay || paused || hover) return undefined;

        const timer = setInterval(() => setOwnIndex(i => (i + 1) % count), seconds * 1000);
        return () => clearInterval(timer);
    }, [canPlay, paused, hover, count, seconds]);

    const onPointerDown = event => {
        startX.current = event.clientX;
    };
    const onPointerUp = event => {
        if (startX.current === null || count < 2) return;
        const dx = event.clientX - startX.current;
        startX.current = null;
        if (Math.abs(dx) > 40) go(current + (dx < 0 ? 1 : -1));
    };

    const strong = slides[current]?.shade === 'STRONG';
    const className = ['hb-hero', strong ? 'is-strong' : '', loading ? 'is-loading' : ''].filter(Boolean).join(' ');

    return (
        <div className="hb">
            <section
                className={className}
                aria-labelledby="hero-title"
                aria-roledescription={count > 1 ? 'карусел' : undefined}
                onMouseEnter={() => setHover(true)}
                onMouseLeave={() => setHover(false)}
                onFocus={() => setHover(true)}
                onBlur={() => setHover(false)}
                onPointerDown={onPointerDown}
                onPointerUp={onPointerUp}
                onPointerCancel={() => { startX.current = null; }}
            >
                <div className="hb-media">
                    <div
                        className="hb-track"
                        style={{ transform: `translateX(-${current * 100}%)` }}
                        aria-live={canPlay && !paused ? 'off' : 'polite'}
                    >
                        {slides.map((slide, i) => (
                            <div
                                key={slide.id}
                                className="hb-slide"
                                role={count > 1 ? 'group' : undefined}
                                aria-roledescription={count > 1 ? 'слайд' : undefined}
                                aria-label={count > 1 ? `${i + 1} от ${count}` : undefined}
                                aria-hidden={i !== current}
                            >
                                <SlideImage slide={slide} device={device} first={i === 0} />
                            </div>
                        ))}
                    </div>
                    <div className="hb-fade" />
                </div>

                <div className="hb-shade" />
                <div className="hb-shade hb-shade--strong" />

                <div className="hb-text">
                    <h1 id="hero-title" className="hb-title">
                        {content.title}{' '}
                        {content.script && <span className="hb-script">{content.script}</span>}
                    </h1>
                    {content.lead && <p className="hb-lead">{content.lead}</p>}
                    {preview ? (
                        <span className="hb-btn">{content.button} <Arrow /></span>
                    ) : (
                        <a href="#products" className="hb-btn">{content.button} <Arrow /></a>
                    )}
                </div>

                {count > 1 && (
                    <div className="hb-dots">
                        {slides.map((slide, i) => (
                            <button
                                key={slide.id}
                                type="button"
                                className={`hb-dot ${i === current ? 'is-on' : ''}`}
                                aria-label={`Покажи снимка ${i + 1}`}
                                aria-current={i === current}
                                onClick={() => go(i)}
                            >
                                <span />
                            </button>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}

function Arrow() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
    );
}
