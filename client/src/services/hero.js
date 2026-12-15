const API = import.meta.env.VITE_API_URL;

async function readJson(response, fallbackMessage) {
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

// Hero на началната страница: текстът и включените снимки.
export async function getHero() {
    const response = await fetch(`${API}/api/hero`, { cache: 'no-cache' });
    return readJson(response, 'Грешка при зареждането на началната страница.');
}

// Админ: текстът и всички снимки, и скритите.
export async function getAdminHero() {
    const response = await fetch(`${API}/api/admin/hero`, { credentials: 'include' });
    return readJson(response, 'Грешка при зареждането на началната страница.');
}

// Админ: записва всичко наведнъж. files – { ключ: File }, ключовете са в data.slides[].desktopFile / mobileFile.
export async function saveAdminHero(data, files) {
    const form = new FormData();
    form.append('data', JSON.stringify(data));

    for (const [key, file] of Object.entries(files)) {
        form.append(key, file, file.name);
    }

    const response = await fetch(`${API}/api/admin/hero`, {
        method: 'PUT',
        credentials: 'include',
        body: form,
    });

    return readJson(response, 'Грешка при запазването. Опитайте отново.');
}
