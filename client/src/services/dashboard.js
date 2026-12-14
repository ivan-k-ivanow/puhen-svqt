const BASE_URL = `${import.meta.env.VITE_API_URL}/api/admin/dashboard`;

async function request(url, fallbackMessage) {
    const response = await fetch(url, { credentials: 'include' });

    if (!response.ok) {
        let message = fallbackMessage;

        try {
            const data = await response.json();
            message = data.message || message;
        } catch {
            // Отговорът не е JSON – ползваме общото съобщение.
        }

        throw new Error(message);
    }

    return response.json();
}

// „Днес“: нови поръчки, срокове, изработка, изпращане, наложен платеж по път, предстоящи срокове.
export function getDashboardToday() {
    return request(`${BASE_URL}/today`, 'Грешка при зареждането на таблото.');
}

// Резултати за период (датите са 'YYYY-MM-DD', включително).
export function getDashboardResults({ from, to, withPickup, compare }) {
    const params = new URLSearchParams({
        from,
        to,
        pickup: withPickup ? '1' : '0',
        compare: compare || 'period',
    });

    return request(`${BASE_URL}/results?${params}`, 'Грешка при зареждането на резултатите.');
}
