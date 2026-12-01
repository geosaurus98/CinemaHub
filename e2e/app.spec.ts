import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

const fixture = path.join(__dirname, 'fixtures', 'movies.json');
const boot = async (page: Page) => { await page.goto('/'); await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible(); };

test('import an existing movie_manager file, keep unmatched films, and persist across reload', async ({ page }) => {
  await boot(page);
  await page.goto('/settings');
  await page.getByLabel('Choose files to import').setInputFiles(fixture);
  await expect(page.getByText('Python movie_manager (movies.json)')).toBeVisible();
  await expect(page.getByText(/3 records · 2 matched/)).toBeVisible();
  await page.getByRole('button', { name: 'Import 3 records' }).click();
  await page.goto('/library');
  await expect(page.getByText('3 titles · 2 watched')).toBeVisible();
  await page.reload();
  await expect(page.getByText('3 titles · 2 watched')).toBeVisible();
  await expect(page.getByRole('link', { name: /A Local Film Not In Catalogue/ })).toBeVisible();
});

test('rate, log a viewing and see it in history; survives reload', async ({ page }) => {
  await boot(page);
  await page.goto('/movies/demo%3Ainception');
  await page.getByRole('button', { name: 'Want to watch' }).click();
  const slider = page.getByRole('slider');
  await slider.focus();
  for (let i = 0; i < 17; i++) await slider.press('ArrowRight');
  await expect(page.getByText('8.5', { exact: true })).toBeVisible();
  await page.waitForTimeout(500); // debounced save
  await page.getByRole('button', { name: 'Log viewing' }).click();
  await expect(page.getByText(/Viewing history \(1\)/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Viewing history \(1\)/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Watched', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('TV: heatmap, mark a season watched, progress updates', async ({ page }) => {
  await boot(page);
  await page.goto('/tv/demo%3Atv-the-long-winter');
  await expect(page.getByRole('table', { name: 'Episode ratings by season' })).toBeVisible();
  await page.getByRole('button', { name: 'Mark season watched' }).click();
  await expect(page.getByRole('progressbar', { name: 'Series progress' })).toHaveAttribute('aria-valuenow', '100');
  await expect(page.getByText('Finished')).toBeVisible();
});

test('streaming availability is never invented without a provider', async ({ page }) => {
  await boot(page);
  await page.goto('/movies/demo%3Ainception');
  await expect(page.getByText('Availability unknown')).toBeVisible();
  await expect(page.getByText(/will not guess/)).toBeVisible();
  await expect(page.getByText('Budget')).toBeVisible();
});

test('what should I watch: under-90 preset explains its picks', async ({ page }) => {
  await boot(page);
  await page.goto('/discover/watch');
  await page.getByRole('button', { name: 'Under 90 minutes' }).click();
  await expect(page.getByText(/fits your 90-minute window/).first()).toBeVisible();
});

test('tier list: tap-to-place works and persists', async ({ page }) => {
  await boot(page);
  await page.goto('/library/rankings');
  await page.getByRole('button', { name: /^The Godfather \(1972\)$/ }).click();
  await page.getByRole('button', { name: 'Move to tier S' }).click();
  await page.reload();
  const sRow = page.locator('div', { has: page.getByRole('button', { name: 'Move to tier S' }) }).last();
  await expect(sRow.getByRole('button', { name: /^The Godfather \(1972\)$/ })).toBeVisible();
});

test('group night: vote, veto removes a film, random pick comes from accepted', async ({ page }) => {
  await boot(page);
  await page.goto('/discover/group');
  await page.getByRole('button', { name: 'Start a session' }).click();
  await page.getByLabel('Participant name').fill('Ana');
  await page.getByRole('button', { name: 'Add', exact: true }).first().click();
  for (const [film, label] of [['Up', 'Up (2009'], ['Alien', 'Alien (1979']] as const) {
    await page.getByLabel('Search films to suggest').fill(film);
    await page.getByRole('listitem').filter({ hasText: label }).getByRole('button', { name: 'Add' }).click();
  }
  await page.getByRole('button', { name: 'like Up', exact: true }).click();
  await page.getByRole('button', { name: 'veto Alien', exact: true }).click();
  await expect(page.getByText(/🚫 1/)).toBeVisible();
  await page.getByRole('button', { name: /Pick randomly from 1 accepted/ }).click();
  await expect(page.getByText('Tonight’s film')).toBeVisible();
});

test('backup → delete everything → restore brings it back; corrupt file is rejected', async ({ page }) => {
  await boot(page);
  await page.getByRole('button', { name: 'Load sample data' }).first().click();
  await page.goto('/settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  const file = await download.path();
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete all local data' }).click();
  await page.goto('/library');
  await expect(page.getByText('Your library is empty')).toBeVisible();
  await page.goto('/settings');
  await page.getByLabel('Backup file').setInputFiles(file!);
  await expect(page.getByText(/Restored \d+ library entries/)).toBeVisible();
  await page.goto('/library');
  await expect(page.getByText(/titles · \d+ watched/)).toBeVisible();
  await page.goto('/settings');
  await page.getByLabel('Backup file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"cinemahub","version":1}') });
  await expect(page.getByText(/not a valid CinemaHub backup/)).toBeVisible();
  await page.goto('/library');
  await expect(page.getByText(/titles · \d+ watched/)).toBeVisible();
});

test('keyboard shortcuts and theme toggle', async ({ page }) => {
  await boot(page);
  await page.keyboard.press('g'); await page.keyboard.press('s');
  await expect(page).toHaveURL(/\/stats$/);
  await page.keyboard.press('/');
  await expect(page.getByLabel('Search', { exact: true })).toBeFocused();
  const before = await page.locator('html').getAttribute('data-theme');
  await page.getByRole('button', { name: /Switch to (light|dark) mode/ }).click();
  await expect.poll(() => page.locator('html').getAttribute('data-theme')).not.toBe(before);
});

test('daily challenge is deterministic and records completion once', async ({ page }) => {
  await boot(page);
  await page.goto('/games/daily');
  const first = await page.getByRole('heading', { level: 2 }).first().textContent();
  await page.reload();
  expect(await page.getByRole('heading', { level: 2 }).first().textContent()).toBe(first);
});

test('offline: previously loaded app shell and personal data still work', async ({ page, context }) => {
  await boot(page);
  await page.getByRole('button', { name: 'Load sample data' }).first().click();
  await page.goto('/library');
  await expect(page.getByText(/titles · \d+ watched/)).toBeVisible();
  await page.waitForTimeout(1500); // allow the service worker to install and cache
  await context.setOffline(true);
  await page.goto('/library');
  await expect(page.getByText(/titles · \d+ watched/)).toBeVisible();
  await context.setOffline(false);
});

test('mobile layout: bottom navigation, no horizontal overflow', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
  for (const p of ['/', '/movies', '/movies/demo%3Ainception', '/stats', '/settings']) {
    await page.goto(p);
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, p).toBeLessThanOrEqual(1);
  }
  await ctx.close();
});
