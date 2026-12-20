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
    expect(body).toMatchObject({ model: 'remove-bg', ephemeral: true, base64: true, parameters: { format: 'png', size: 'auto' } });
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
