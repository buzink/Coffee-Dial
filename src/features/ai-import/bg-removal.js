import { normalizeIntegrationPreferences } from '../../core/integration-preferences.js';

const LEONARDO_URL = 'https://cloud.leonardo.ai/api/rest/v2/generationssync';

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
        const result = payload?.generateSync?.results?.[0];
        if (!result?.dataB64 || (result.contentType && result.contentType !== 'image/png')) {
            throw new Error('Leonardo.Ai returned no PNG image.');
        }
        const bytes = Uint8Array.from(atob(result.dataB64), char => char.charCodeAt(0));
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
