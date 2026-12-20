import { normalizeIntegrationPreferences } from '../../core/integration-preferences.js';

const LEONARDO_URL = 'https://cloud.leonardo.ai/api/rest/v2/generationssync';

// The REST schema returns results directly. The migration guide wraps them in generateSync.
export const readLeonardoGeneration = payload =>
    Array.isArray(payload?.results) ? payload : payload?.generateSync ?? payload?.data?.generateSync;

const toPngFileName = (inputName = 'coffee-image') => {
    const normalized = `${inputName}`.trim() || 'coffee-image';
    const lastDot = normalized.lastIndexOf('.');
    const stem = lastDot > 0 ? normalized.slice(0, lastDot) : normalized;
    return `${stem}.png`;
};

const encodeImage = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the coffee image.'));
    reader.readAsDataURL(file);
});

export const createBgRemovalModule = ({
    getIntegrationPreferences,
    fetchFn = (...args) => fetch(...args)
} = {}) => {
    const resolveRemoveBgPrefs = () =>
        normalizeIntegrationPreferences(getIntegrationPreferences?.()).removeBg;

    const removeCoffeeImageBackground = async (
        file,
        { force = false } = {}
    ) => {
        if (!file) return file;

        const removeBgPrefs = resolveRemoveBgPrefs();
        if (!force && !removeBgPrefs.enabled) return file;

        const apiKey = `${removeBgPrefs.apiKey || ''}`.trim();
        if (!apiKey) {
            const error = new Error('Enter your Leonardo.Ai API key in Preferences > Integrations.');
            error.code = 'leonardo-key-required';
            throw error;
        }

        const data = await encodeImage(file);
        const response = await fetchFn(LEONARDO_URL, {
            method: 'POST',
            redirect: 'error',
            headers: {
                Authorization: 'Bearer ' + apiKey,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'remove-bg',
                ephemeral: true,
                base64: true,
                parameters: {
                    size: 'auto',
                    format: 'png',
                    guidances: { image_reference: [{ image: { type: 'BASE64', data } }] }
                }
            })
        });
        if (!response.ok) {
            const messages = {
                401: 'Check your Leonardo.Ai API key in Preferences > Integrations.',
                402: 'Check your Leonardo.Ai API credit balance.',
                413: 'Try a smaller image.',
                429: 'Leonardo.Ai is rate limiting requests. Try again later.'
            };
            throw new Error(messages[response.status] || `Leonardo.Ai request failed (${response.status}).`);
        }

        const payload = await response.json().catch(() => null);
        const generation = readLeonardoGeneration(payload);
        const result = generation?.results?.[0];
        let bytes;
        if (result?.dataB64) {
            try {
                const encoded = result.dataB64.replace(/^data:image\/png;base64,/i, '');
                bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
            } catch {
                throw new Error('Leonardo.Ai returned invalid image encoding.');
            }
        } else if (result?.url) {
            // Retrieve the existing result without forwarding the key or repeating the paid POST.
            const url = URL.parse(result.url);
            if (!url || url.protocol !== 'https:' || url.username || url.password || url.port ||
                !/\.(?:leonardo\.ai|amazonaws\.com)$/i.test(url.hostname)) {
                throw new Error('Leonardo.Ai returned an unsupported image link.');
            }
            try {
                const image = await fetchFn(url.href, {
                    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store'
                });
                if (!image.ok) throw new Error();
                bytes = new Uint8Array(await image.arrayBuffer());
            } catch {
                throw new Error('Leonardo.Ai processed the photo but the download failed.');
            }
        } else if (generation?.blockedCount > 0) {
            throw new Error('Leonardo.Ai blocked the output.');
        } else if (payload?.errors?.length || payload?.error) {
            throw new Error('Leonardo.Ai reported a processing error.');
        } else {
            const reason = !payload ? 'invalid JSON' : !generation ? 'missing results'
                : !result ? 'empty results' : 'missing image data and URL';
            throw new Error(`Leonardo.Ai returned no image (${reason}).`);
        }
        if (![137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => bytes[i] === value)) {
            throw new Error('Leonardo.Ai returned a non-PNG file.');
        }
        const outputBlob = new Blob([bytes], { type: 'image/png' });
        // Only replace the previous photo if the result decodes successfully.
        const bitmap = await createImageBitmap(outputBlob);
        bitmap.close();

        return new File(
            [outputBlob],
            toPngFileName(file?.name || 'coffee-image'),
            { type: 'image/png', lastModified: Date.now() }
        );
    };

    return {
        removeCoffeeImageBackground
    };
};
