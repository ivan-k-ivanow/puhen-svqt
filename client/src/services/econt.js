// Списъците на Еконт (през нашия сървър): градове и офиси.
const BASE_URL = `${import.meta.env.VITE_API_URL}/api/econt`;

async function request(url) {
    const response = await fetch(url);

    if (!response.ok) {
        let message = 'Списъкът на Еконт не се зареди.';

        try {
            message = (await response.json()).message || message;
        } catch {
            // Отговорът не е JSON.
        }

        throw new Error(message);
    }

    return response.json();
}

// withOffices – само градове с офис на Еконт.
export async function searchCities(query, { withOffices = false } = {}) {
    const params = new URLSearchParams({ q: query });

    if (withOffices) {
        params.set('offices', '1');
    }

    const { cities } = await request(`${BASE_URL}/cities?${params}`);
    return cities;
}

// Офисите в един град се пазят, докато страницата е отворена.
const officesByCity = new Map();

export function getOffices(cityId) {
    if (!officesByCity.has(cityId)) {
        const pending = request(`${BASE_URL}/cities/${cityId}/offices`)
            .then(data => data.offices)
            .catch(error => {
                officesByCity.delete(cityId);
                throw error;
            });

        officesByCity.set(cityId, pending);
    }

    return officesByCity.get(cityId);
}
