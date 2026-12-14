// Откъде е дошла поръчка от сайта – по записаните UTM параметри и маркери от рекламите.
//
// Реклама в Meta:
//   нова схема: utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}
//   стара схема (до декември 2026): utm_source={{campaign.name}}&utm_medium={{adset.name}}&utm_campaign={{ad.name}}
// Само fbclid без UTM Meta слага и на обикновени линкове от постове и профила – брои се за органично.

const PAID_MEDIUMS = ['paid', 'cpc', 'ppc', 'paid_social', 'paidsocial', 'social_paid', 'paid-social', 'ads', 'ad'];
const META_SOURCES = ['facebook', 'fb', 'instagram', 'ig', 'meta', 'an', 'msg', 'messenger'];

const lower = value => String(value ?? '').trim().toLowerCase();

// → { source: 'meta' | 'google' | 'tiktok' | 'other_ads' | 'organic', campaign? }
export function classifyAttribution(attribution) {
    const a = attribution && typeof attribution === 'object' ? attribution : {};
    const source = lower(a.utm_source);
    const medium = lower(a.utm_medium);
    // Приемаме и разменени utm_source/utm_medium.
    const isPaid = PAID_MEDIUMS.includes(medium) || PAID_MEDIUMS.includes(source);
    const network = PAID_MEDIUMS.includes(source) ? medium : source;
    const fromMeta = Boolean(a.fbclid || a.fbc);

    if (a.gclid || a.gbraid || a.wbraid) return { source: 'google', campaign: a.utm_campaign || null };
    if (a.ttclid) return { source: 'tiktok', campaign: a.utm_campaign || null };

    if (isPaid) {
        if (META_SOURCES.includes(network) || (!network && fromMeta)) return { source: 'meta', campaign: a.utm_campaign || null };
        if (network === 'google') return { source: 'google', campaign: a.utm_campaign || null };
        if (network === 'tiktok') return { source: 'tiktok', campaign: a.utm_campaign || null };
        if (fromMeta) return { source: 'meta', campaign: a.utm_campaign || null };
        return { source: 'other_ads', campaign: a.utm_campaign || null };
    }

    // Старата схема: в utm_source е името на кампанията. Органичните линкове от Meta нямат UTM.
    if (a.utm_source && (fromMeta || String(a.utm_source).includes('|'))) {
        return { source: 'meta', campaign: a.utm_source };
    }

    return { source: 'organic', campaign: null };
}
