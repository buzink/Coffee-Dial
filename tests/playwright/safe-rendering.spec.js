import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.route('**/render-test', (route) => route.fulfill({ contentType: 'text/html', body: '<body></body>' }));
    await page.goto('/render-test');
});

test('friend names remain text and quoted IDs stay a single action argument', async ({ page }) => {
    const name = 'A & B <strong>Visitor</strong> "C"';
    const uid = "O'Brien, \\u0027'); other(); next(' \" & <i>";
    await page.evaluate(async ({ name, uid }) => {
        const { createSocialModule } = await import('/src/features/social/social.module.js');
        const { initViewBindings } = await import('/src/app/view-bindings.js');
        document.body.innerHTML = '<div id="followingList"></div><div id="followersList"></div><div id="blockedUsersList"></div>';
        const noop = () => {};
        const dataService = {
            db: {}, collection: noop, query: noop, where: noop, getDoc: noop, doc: noop,
            setDoc: noop, updateDoc: noop, deleteDoc: noop, limit: noop, writeBatch: noop,
            getDocs: async () => [{ data: () => ({ uid, name }) }]
        };
        const social = createSocialModule({
            dataService, getCurrentUser: () => ({ uid: 'mine' }), getCurrentView: () => 'mine',
            getFollowing: () => [], setFollowingState: noop, setFollowersState: noop
        });
        await social.loadFollowingList();
        await social.loadFollowersList();
        await social.loadBlockedUsersList();
        window.calls = [];
        const record = (id) => window.calls.push(id);
        initViewBindings({ unfollowUser: record, removeFollower: record, removeBlockedUser: record, other: record, next: record });
    }, { name, uid });
    expect(await page.locator('span').allTextContents()).toEqual([name, name, name]);
    await expect(page.locator('strong, i')).toHaveCount(0);
    for (const button of await page.locator('button').all()) await button.click();
    expect(await page.evaluate(() => window.calls)).toEqual([uid, uid, uid]);
});

test('import preview and brew row preserve punctuation without adding elements or attributes', async ({ page }) => {
    const value = 'A & B " data-extra="yes"><strong>Blend</strong>';
    await page.evaluate(async (value) => {
        const { createImportExportModule } = await import('/src/features/import-export/import-export.js');
        const { createBrewsVmModule } = await import('/src/features/brews/brews.vm.js');
        document.body.innerHTML = '<table id="importPreview"><tbody id="importPreviewBody"></tbody></table><table><tr id="row"></tr></table>';
        const brew = { method: value, farmer: value, notes: value, improve: value, weight: value, ratio: value };
        const noop = () => {};
        const dataService = { db: {}, collection: noop, doc: noop, writeBatch: noop };
        createImportExportModule({ dataService }).renderImportPreview([brew]);
        const vm = createBrewsVmModule();
        const typeDisplay = { name: value, roaster: value, decaf: true };
        const rowDisplay = vm.buildTableRowDisplayModel({ brew, typeDisplay });
        document.querySelector('#row').innerHTML = vm.buildTableRowHtml({
            brew, typeDisplay, rowDisplay, columnPreferences: {}, timeText: '', actionsHtml: '', ratingHtml: '', tempBadgeHtml: ''
        });
    }, value);
    await expect(page.locator('strong, [data-extra]')).toHaveCount(0);
    await expect(page.locator('#importPreview td').nth(1)).toHaveText(value);
    await expect(page.locator('#row td').first()).toHaveText(value + value);
    await expect(page.locator('#row td[title]').first()).toHaveAttribute('title', value);
});

test('external navigation only opens web URLs in an isolated tab', async ({ page }) => {
    const calls = await page.evaluate(async () => {
        const { openWebUrl } = await import('/src/core/safe-html.js');
        const calls = [];
        window.open = (...args) => calls.push(args);
        for (const input of ['javascript:void(0)', 'data:text/plain,test', '//example.org', 'https://', 'https://example.org/a?b=1&c=2']) openWebUrl(input);
        return calls;
    });
    expect(calls).toEqual([['https://example.org/a?b=1&c=2', '_blank', 'noopener,noreferrer']]);
});

test('column labels stay text and the matching toggle still saves its exact ID', async ({ page }) => {
    const value = 'A & B " data-extra="yes"><em>Blend</em>';
    await page.evaluate(async (value) => {
        const { createBrewsTablePrefModule } = await import('/src/features/brews/brews-table-pref.js');
        document.body.innerHTML = '<div id="brewsTablePrefsList"></div>';
        createBrewsTablePrefModule({
            columnDefs: [{ id: value, label: value }],
            getColumnPreferences: () => ({}),
            setColumnPreferences: () => {},
            renderTable: () => {}
        }).openBrewsTablePrefs();
    }, value);
    await expect(page.locator('em, [data-extra]')).toHaveCount(0, { timeout: 1000 });
    await expect(page.locator('span')).toHaveText(value);
    await expect(page.locator('label')).toHaveAttribute('for', 'brew_pref_' + value);
    await page.getByRole('checkbox').uncheck();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('columnPreferences')))).toEqual({ [value]: false });
});

test('brew recipe copies and decaf labels preserve quoted names and step descriptions', async ({ page }) => {
    const value = 'A & B " data-extra="yes"><em>Blend</em>';
    await page.evaluate(async (value) => {
        const { createRecipesFeature } = await import('/src/features/recipes/recipes.js');
        const { formatCoffeeCellHtml } = await import('/src/core/coffee-display.js');
        const recipe = { name: value, method: value, steps: [{ type: 'custom', name: value, startSec: 0, description: value }] };
        document.body.innerHTML = createRecipesFeature().brewCardRecipeHtml({ recipe, recipeId: value })
            + '<section>' + formatCoffeeCellHtml({ name: value, farmer: 'Farm', roaster: value, decaf: true }) + '</section>';
    }, value);
    await expect(page.locator('em, [data-extra]')).toHaveCount(0);
    await expect(page.locator('[data-brew-card-recipe]')).toHaveAttribute('data-brew-card-recipe', value);
    await expect(page.locator('.recipe-step-desc')).toHaveText(value);
    await expect(page.locator('section > div')).toHaveText(value + ' - Farm');
    await expect(page.locator('section > span')).toHaveText(value);
});
