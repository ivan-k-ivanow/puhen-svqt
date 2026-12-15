import { useEffect, useState } from 'react';
import { getHero } from '../../services/hero';
import HeroBanner from './HeroBanner';
import { DEFAULT_HERO, FALLBACK_SLIDE } from './hero-content';

const CACHE_KEY = 'hero-v1';

// Последният зареден hero – при следващо отваряне се показва веднага.
function readCache() {
    try {
        return JSON.parse(localStorage.getItem(CACHE_KEY)) ?? null;
    } catch {
        return null;
    }
}

function writeCache(hero) {
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(hero));
    } catch {
        // Без кеш – просто ще се зареди пак следващия път.
    }
}

export default function Hero() {
    const [hero, setHero] = useState(readCache);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        // Ако сървърът се бави, показваме текста по подразбиране, вместо празно място.
        const slow = setTimeout(() => setFailed(true), 3000);

        getHero()
            .then(data => {
                if (cancelled) return;
                setHero(data);
                writeCache(data);
            })
            .catch(() => {
                if (!cancelled) setFailed(true);
            })
            .finally(() => clearTimeout(slow));

        return () => {
            cancelled = true;
            clearTimeout(slow);
        };
    }, []);

    const data = hero ?? (failed ? DEFAULT_HERO : null);
    // Без включени снимки остава досегашната снимка на сайта.
    const slides = data ? (data.slides?.length ? data.slides : [FALLBACK_SLIDE]) : [];

    return (
        <HeroBanner
            content={data ?? DEFAULT_HERO}
            slides={slides}
            seconds={data?.seconds ?? DEFAULT_HERO.seconds}
            loading={!data}
        />
    );
}
