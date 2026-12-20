import { test, expect } from '@playwright/test';

const waitForTableReady = async (page, selector) => {
    await expect(page.locator(selector)).toBeVisible();
    await page.waitForTimeout(100);
};

const openMenuItem = async (page, itemSelector) => {
    await page.locator('#mainMenuBtn').click();
    await expect(page.locator('#mainMenuDropdown')).toBeVisible();
    await page.locator(itemSelector).click();
};

test('happy flow: add brew for new coffee creates coffee type, bean, and brew', async ({ page }) => {
    await page.goto('/index.html?smoke=1&e2eSeed=1');

    await page.waitForFunction(
        () => {
            const report = window.__coffeeDialSmokeReport;
            return !!report && report.commandFlows?.status !== 'pending';
        },
        null,
        { timeout: 30_000 }
    );

    const initialCounts = await page.evaluate(() => window.__coffeeDialApp?.getE2EStateSnapshot?.()?.counts || null);
    expect(initialCounts).toBeTruthy();

    const suffix = Date.now().toString().slice(-6);
    const roaster = `Smoke Roaster ${suffix}`;
    const farmer = `Smoke Farmer ${suffix}`;

    await page.locator('#menuAddBrewBtn').click();
    await expect(page.locator('#brewFormModal')).toBeVisible();
    await expect(page.locator('#coffeeForm')).toBeVisible();

    await page.locator('#savedBeanSelect').selectOption('');
    await page.locator('#roaster').fill(roaster);
    await page.locator('#farmer').fill(farmer);
    await page.locator('#origin').fill('Ethiopia');
    await page.locator('#processing').fill('Natural');
    await page.locator('#variety').fill('Heirloom');
    await page.locator('#roastType').selectOption('Light');
    await page.locator('#method').selectOption('V60');
    await page.locator('#drinkType').selectOption('Filter Coffee');
    await page.locator('#inputWeight').fill('15');
    await page.locator('#inputYield').fill('240');
    await page.locator('#time').fill('165');
    await page.locator('#notes').fill('Smoke test add flow');

    await page.locator('#brewFormModal [data-action-click="submitBrewFormModal(event)"]').click();
    await page.waitForFunction(
        (before) => {
            const counts = window.__coffeeDialApp?.getE2EStateSnapshot?.()?.counts;
            if (!counts) return false;
            return (
                counts.brews === before.brews + 1 &&
                counts.beans === before.beans + 1 &&
                counts.coffeeTypes === before.coffeeTypes + 1
            );
        },
        initialCounts,
        { timeout: 10_000 }
    );

    await openMenuItem(page, '#menuBeansBtn');
    await waitForTableReady(page, '#beansTableBody');
    await expect(page.locator('#beansTableBody tr td').filter({ hasText: farmer }).first()).toBeVisible();
    await page.locator('#headerNav [data-nav-page="brews"]').click();
    await expect(page.locator('#beansPage')).toBeHidden();

    await openMenuItem(page, '#menuCoffeesBtn');
    await waitForTableReady(page, '#coffeeTypesTableBody');
    await expect(page.locator('#coffeeTypesTableBody tr td').filter({ hasText: roaster }).first()).toBeVisible();
    await page.locator('#headerNav [data-nav-page="brews"]').click();
    await expect(page.locator('#coffeeTypesPage')).toBeHidden();

    const finalCounts = await page.evaluate(() => window.__coffeeDialApp?.getE2EStateSnapshot?.()?.counts || null);
    expect(finalCounts).toEqual({
        brews: initialCounts.brews + 1,
        beans: initialCounts.beans + 1,
        coffeeTypes: initialCounts.coffeeTypes + 1
    });
});

test('saving to an existing bag shows the brew and remaining grams', async ({ page }) => {
    await page.goto('/index.html?smoke=1&e2eSeed=1');
    await page.waitForFunction(() => window.__coffeeDialSmokeReport?.commandFlows &&
        window.__coffeeDialSmokeReport.commandFlows.status !== 'pending');
    await page.locator('#menuAddBrewBtn').click();
    await page.locator('#savedBeanSelect').selectOption('bean-ethiopia-1');
    await page.locator('#method').selectOption('V60');
    await page.locator('#drinkType').selectOption('Filter Coffee');
    await page.locator('#inputWeight').fill('15');
    await page.locator('#inputYield').fill('240');
    await page.locator('#time').fill('165');
    await page.locator('#notes').fill('Existing bag check');
    await page.locator('#brewFormModal [data-action-click="submitBrewFormModal(event)"]').click();
    await expect(page.locator('#brewFormModal')).toBeHidden();
    await expect(page.getByRole('row').filter({ hasText: 'Existing bag check' })).toHaveCount(1);
    await openMenuItem(page, '#menuBeansBtn');
    await expect(page.locator('#beansTableBody tr').filter({ hasText: 'Alemu' })).toContainText('202.0g');
});

test('offline Save survives reload and waits for manual Save after reconnect', async ({ page, context }) => {
    await page.goto('/index.html?e2eSeed=1');
    await page.locator('#menuAddBrewBtn').click();
    await page.locator('#savedBeanSelect').selectOption('bean-ethiopia-1');
    await page.locator('#method').selectOption('V60');
    await page.locator('#drinkType').selectOption('Filter Coffee');
    await page.locator('#inputWeight').fill('15');
    await page.locator('#inputYield').fill('240');
    await page.locator('#time').fill('165');
    await page.locator('#notes').fill('Recovered draft');
    await context.setOffline(true);
    await page.locator('#brewFormModal [data-action-click="submitBrewFormModal(event)"]').click();
    const drafts = page.locator('#brewDrafts');
    await expect(drafts).toContainText('Saved on this device');
    await context.setOffline(false);
    await expect(drafts.getByText('Save brew')).toBeVisible();
    await page.reload();
    await expect(drafts).toContainText('V60');
    const row = page.getByRole('row').filter({ hasText: 'Recovered draft' });
    await expect(row).toHaveCount(0);
    await drafts.getByText('Save brew').click();
    await expect(row).toHaveCount(1);
    await expect(drafts).toBeEmpty();
    await openMenuItem(page, '#menuBeansBtn');
    await expect(page.locator('#beansTableBody tr').filter({ hasText: 'Alemu' })).toContainText('202.0g');
});

test('a lost acknowledgement is checked per account without replaying the write', async ({ page }) => {
    await page.route('**/draft-test', route => route.fulfill({ contentType: 'text/html', body: '<div id="brewDrafts"></div>' }));
    await page.goto('/draft-test');
    await page.evaluate(async () => {
        const { createBrewDrafts } = await import('/src/features/brews/brew-drafts.js');
        let uid = 'first';
        let reachable = false;
        window.writes = 0;
        const repo = {
            addCoffee: async () => { window.writes++; throw new Error('Acknowledgement lost'); },
            readBrew: async () => {
                if (!reachable) throw new Error('Disconnected');
                return { weight: 15 };
            }
        };
        const drafts = createBrewDrafts({ repo, getUid: () => uid, showToast: msg => document.title = msg });
        window.switchUser = async (user, online) => {
            uid = user;
            reachable = online;
            await drafts.refresh();
        };
        await drafts.submit({ uid, id: 'one', payload: { method: 'V60', updatedAt: new Date().toISOString() }, options: {} });
    });
    const panel = page.locator('#brewDrafts');
    await expect(panel).toContainText('V60');
    await page.evaluate(() => window.switchUser('second', false));
    await expect(panel).toBeEmpty();
    await page.evaluate(() => window.switchUser('first', true));
    await expect(page).toHaveTitle(/Brew saved/);
    await expect(panel).toBeEmpty();
    expect(await page.evaluate(() => window.writes)).toBe(1);
});
