import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
const endpoint = 'https://cloud.leonardo.ai/api/rest/v2/generationssync';

test('scissors use the personal Leonardo key even with auto removal disabled', async ({ page }) => {
    await page.route('**/tests/fixtures/smoke-seed.json', async route => {
        const seed = await (await route.fetch()).json();
        seed.coffeeTypes[0].imageUrl = new URL('/img/icon.png', route.request().url()).href;
        seed.integrationPrefs = { removeBg: { apiKey: 'fixture-only', enabled: false } };
        await route.fulfill({ json: seed });
    });
    await page.route(endpoint, route => route.fulfill({ status: 401, json: {} }));
    await page.goto('/index.html?e2eSeed=1');
    await page.locator('#headerNav [data-nav-page="coffees"]').click();
    await page.locator('#coffeeTypesTableBody tr[data-id]').first().getByText('Alemu').first().click();
    await expect(page.locator('#coffeeTypeRemoveBgBtn')).toBeVisible();
    const sent = page.waitForRequest(endpoint);
    await page.locator('#coffeeTypeRemoveBgBtn').click();
    const request = await sent;
    expect(request.headers().authorization).toBe('Bearer fixture-only');
    const body = request.postDataJSON();
    expect(body).toMatchObject({ model: 'remove-bg', public: false, ephemeral: true, base64: true, parameters: { format: 'png', size: 'auto' } });
    expect(body.parameters.guidances.image_reference[0].image).toMatchObject({ type: 'BASE64', data: expect.any(String) });
    await expect(page.getByText(/Failed to remove background: Check your Leonardo/).first()).toBeVisible();
    await expect(page.locator('#coffeeTypeCardImage')).toHaveAttribute('src', /icon[.]png$/);
});

test('automatic removal returns a readable PNG and skips disabled requests', async ({ page }) => {
    await page.goto('/index.html?e2eSeed=1');
    const result = await page.evaluate(async () => {
        const { createBgRemovalModule } = await import('/src/features/ai-import/bg-removal.js');
        const png = document.createElement('canvas').toDataURL('image/png').split(',')[1];
        const file = new File(['image'], 'bag.jpg', { type: 'image/jpeg' });
        const prefs = { enabled: false, apiKey: 'fixture-only' };
        let calls = 0;
        const { removeCoffeeImageBackground: remove } = createBgRemovalModule({
            getIntegrationPreferences: () => ({ removeBg: prefs }),
            fetchFn: async () => {
                calls++;
                return Response.json({ generateSync: { results: [{ dataB64: png, contentType: 'image/png' }] } });
            }
        });
        const skipped = await remove(file) === file;
        prefs.enabled = true;
        const output = await remove(file);
        prefs.apiKey = '';
        const code = await remove(file).catch(error => error.code);
        return { skipped, calls, name: output.name, type: output.type, size: output.size, code };
    });
    expect(result).toMatchObject({ skipped: true, calls: 1, name: 'bag.png', type: 'image/png', code: 'leonardo-key-required' });
    expect(result.size).toBeGreaterThan(0);
});

test('temporary results use a separate credential-free download and never retry generation', async ({ page }) => {
    await page.goto('/index.html?e2eSeed=1');
    const outcome = await page.evaluate(async () => {
        const { createBgRemovalModule } = await import('/src/features/ai-import/bg-removal.js');
        const png = document.createElement('canvas').toDataURL().split(',')[1];
        const file = new File(['image'], 'bag.jpg');
        const requests = [];
        let generation = { id: 'fixture', blockedCount: 0, results: [{ url: 'https://cdn.leonardo.ai/photo.png' }] };
        const { removeCoffeeImageBackground: remove } = createBgRemovalModule({
            getIntegrationPreferences: () => ({ removeBg: { apiKey: 'fixture-only', enabled: true } }),
            fetchFn: async (url, options) => {
                requests.push(options.method || 'GET');
                if (options.method === 'POST') return Response.json(generation);
                if (options.headers || options.credentials !== 'omit' || options.redirect !== 'error') throw new Error();
                return new Response(Uint8Array.from(atob(png), c => c.charCodeAt(0)));
            }
        });
        const output = await remove(file);
        generation = { results: [{ dataB64: png, contentType: 'image/png; charset=binary' }] };
        const inline = await remove(file);
        generation = { results: [{ url: 'https://example.org/photo' }] };
        const unsafe = await remove(file).catch(error => error.message);
        generation = { results: [], blockedCount: 1 };
        const blocked = await remove(file).catch(error => error.message);
        return { requests, same: output.size === inline.size, unsafe, blocked };
    });
    expect(outcome).toEqual({ requests: ['POST', 'GET', 'POST', 'POST', 'POST'], same: true,
        unsafe: 'Leonardo.Ai returned an unsupported image link.', blocked: 'Leonardo.Ai blocked the output.' });
});

test('HTTP 200 validation failures are reported without exposing response details or retrying', async ({ page }) => {
    await page.goto('/index.html?e2eSeed=1');
    const result = await page.evaluate(async () => {
        const { createBgRemovalModule } = await import('/src/features/ai-import/bg-removal.js');
        const requests = [];
        const service = createBgRemovalModule({
            getIntegrationPreferences: () => ({ removeBg: { apiKey: 'fixture-only', enabled: true } }),
            fetchFn: async (_, options) => {
                requests.push(JSON.parse(options.body).public);
                return Response.json([{
                    message: 'public must be boolean',
                    extensions: { statusCode: 400, code: 'BAD_REQUEST', errorCode: 1, errorMessages: ['private detail'] }
                }]);
            }
        });
        const message = await service.removeCoffeeImageBackground(new File(['image'], 'bag.jpg')).catch(e => e.message);
        return { requests, message };
    });
    expect(result).toEqual({ requests: [false], message: 'Leonardo.Ai requires a boolean public setting (400).' });
});
