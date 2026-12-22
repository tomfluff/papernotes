import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The synthetic demo paper (scripts/make-demo-paper.mjs): 6 comments on 3 pages, an outline.
async function openDemo(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Try the demo paper' }).click();
  await expect(page.locator('.card')).toHaveCount(6);
  await expect(page.locator('.cmark').first()).toBeVisible();
}
const card = (page: Page, n: number) => page.locator('.card').filter({ has: page.locator(`.num:text-is("#${n}")`) });

test('opens the demo paper: numbered comments, linked highlight, hidden review state', async ({ page }) => {
  await openDemo(page);
  await expect(page.locator('.card .num')).toHaveText(['#1', '#2', '#3', '#4', '#5', '#6']);
  // The empty highlight beside note #3 is its anchor text, not a comment of its own.
  await expect(card(page, 3).locator('.excerpt')).toContainText('saved in the browser');
  await expect(card(page, 3).locator('.excerpt .kind')).toHaveText('Highlighted text');
  // "Accepted set by …" is bookkeeping, not a reply; the real reply is listed.
  await expect(card(page, 1).locator('.thread li')).toHaveCount(1);
  await expect(card(page, 2).locator('.thread')).toHaveCount(0);
});

test('outline counts the comments in each section', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('tab', { name: 'Outline' }).click();
  const counts = page.locator('.outline button');
  await expect(counts.filter({ hasText: '1 Introduction' })).toContainText('1');
  await expect(counts.filter({ hasText: '2 Method' }).first()).toContainText('2');
  await expect(counts.filter({ hasText: '2.1 Participants' })).toContainText('1');
  await expect(counts.filter({ hasText: '3 Results' })).toContainText('2');
});

test('a marker clicked while the outline is open shows its comment', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('tab', { name: 'Outline' }).click();
  await page.locator('.cmark', { hasText: '2' }).first().click();
  await expect(page.getByRole('tab', { name: /Comments/ })).toHaveAttribute('aria-selected', 'true');
  await expect(card(page, 2)).toHaveClass(/current/);
  await expect(card(page, 2).locator('.num')).toBeFocused();
});

test('a collapsed card stays collapsed when it becomes current', async ({ page }) => {
  await openDemo(page);
  await card(page, 2).getByRole('button', { name: 'Details of comment 2' }).click();
  await expect(card(page, 2)).toHaveClass(/collapsed/);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(card(page, 2)).toHaveClass(/current/);
  await expect(card(page, 2)).toHaveClass(/collapsed/);
});

test('deciding on another card does not move the PDF', async ({ page }) => {
  await openDemo(page);
  const pdf = page.locator('#viewerContainer');
  const before = await pdf.evaluate((el) => el.scrollTop);
  await card(page, 5).locator('label.choice', { hasText: 'Won’t do' }).click();
  await expect(card(page, 5)).toHaveClass(/current/);
  await expect(card(page, 5).locator('.status-pill')).toHaveAttribute('title', 'Decision: Won’t do');
  await page.waitForTimeout(400);
  expect(await pdf.evaluate((el) => el.scrollTop)).toBe(before);
});

test('replies are kept after a reload and exported in the review file', async ({ page }) => {
  await openDemo(page);
  await card(page, 1).getByLabel('Your reply to #1').fill('Cited the survey.');
  await expect(page.locator('.cmark.answered')).toHaveCount(1);
  await page.waitForTimeout(400); // autosave debounce
  await page.reload(); // the last paper reopens by itself
  await expect(card(page, 1).getByLabel('Your reply to #1')).toHaveValue('Cited the survey.');

  await page.getByRole('button', { name: /Export/ }).click();
  await page.getByLabel(/Review file/).check();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
  const bundle = JSON.parse(readFileSync((await download.path())!, 'utf8'));
  expect(bundle.app).toBe('papernotes');
  expect(bundle.comments.find((c: { n: number }) => c.n === 1).reply).toBe('Cited the survey.');
});

test('going to a comment never scrolls the app itself', async ({ page }) => {
  await openDemo(page);
  for (const n of [1, 2]) await page.locator('.cmark', { hasText: String(n) }).first().click();
  await card(page, 6).locator('.num').click();
  await card(page, 6).locator('label.choice', { hasText: 'Discuss' }).click();
  await page.waitForTimeout(600); // smooth scrolling
  const doc = await page.evaluate(() => ({ top: document.documentElement.scrollTop, extra: document.documentElement.scrollHeight - innerHeight }));
  expect(doc).toEqual({ top: 0, extra: 0 });
  await expect(page.locator('.foot')).toBeInViewport({ ratio: 1 });
});

test('with numbers hidden, the highlighted text opens its comment', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Hide comment numbers' }).click();
  const one = page.locator('.cmark.on-text').first();
  await expect(one).toHaveCSS('opacity', '0');
  const box = (await page.locator('.cbox').first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(card(page, 1)).toHaveClass(/current/);
  // A note with no highlight keeps a ring to click.
  await page.locator('.cmark:not(.on-text)').first().click();
  await expect(card(page, 2)).toHaveClass(/current/);
  // Keyboard users still reach the number, and see it on focus.
  await page.locator('#viewerContainer').focus();
  await page.keyboard.press('Tab'); // the page's text
  await page.keyboard.press('Tab');
  await expect(page.locator('.cmark.on-text:focus')).toHaveCSS('opacity', '1');
  await page.locator('#viewerContainer').focus();
  await page.keyboard.press('n');
  await expect(one).toHaveCSS('opacity', '1');
});

test('dragging over highlighted text still selects it', async ({ page }) => {
  await openDemo(page);
  const b = (await page.locator('.cbox').first().boundingBox())!;
  await page.mouse.move(b.x + 6, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 6, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection()!.toString().length)).toBeGreaterThan(5);
  await expect(page.locator('.card.current')).toHaveCount(0);
});

test('papers: rename, reopen, keep replies apart, delete', async ({ page }) => {
  await openDemo(page);
  await card(page, 1).getByLabel('Your reply to #1').fill('First paper.');
  // The same paper with different bytes, as when a second reviewer sends their own copy.
  const pdf = Buffer.concat([readFileSync('public/demo/demo-paper.pdf'), Buffer.from('\n% copy\n')]);
  const menu = page.locator('.paper-btn');
  await menu.click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /Add a PDF/ }).click()]);
  await chooser.setFiles({ name: 'reviewer-2.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(card(page, 1).getByLabel('Your reply to #1')).toHaveValue('');

  await menu.click();
  const rows = page.locator('#paper-menu .paper-row');
  await expect(rows).toHaveCount(2);
  page.once('dialog', (d) => d.accept('Second copy'));
  await rows.first().getByRole('button', { name: /^Rename/ }).click();
  await expect(menu).toContainText('Second copy');
  await expect(rows.nth(1)).toContainText('1 of 6 replied');
  await rows.nth(1).locator('.paper-main').click();
  await expect(card(page, 1).getByLabel('Your reply to #1')).toHaveValue('First paper.');

  // Deleting the open paper returns to the start screen; the other one is still there after a reload.
  await menu.click();
  page.once('dialog', (d) => d.accept());
  await rows.first().getByRole('button', { name: /^Delete/ }).click();
  await expect(page.getByRole('heading', { name: 'Papers in this browser' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.paper-row')).toHaveCount(1);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('papernotes:')).length)).toBe(0);
  await page.locator('.paper-main', { hasText: 'Second copy' }).click();
  await expect(page.locator('.card')).toHaveCount(6);
  await expect(page.locator('.cmark').first()).toBeVisible();
});

test('clicking a current comment again deselects it, and Next carries on from there', async ({ page }) => {
  await openDemo(page);
  const current = page.locator('.card.current');
  const marker = page.locator('.cmark', { hasText: '2' }).first();
  await marker.click();
  await expect(card(page, 2)).toHaveClass(/current/);
  await marker.click();
  await expect(current).toHaveCount(0);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(card(page, 3)).toHaveClass(/current/);

  await card(page, 1).locator('.num').click();
  await card(page, 1).locator('.num').click();
  await expect(current).toHaveCount(0);
  await card(page, 1).locator('.ctext').click();
  await expect(card(page, 1)).toHaveClass(/current/);
  await card(page, 1).locator('.decision legend').click(); // a near miss while replying
  await expect(card(page, 1)).toHaveClass(/current/);
  await card(page, 1).locator('.ctext').click();
  await expect(current).toHaveCount(0);

  const b = (await page.locator('.cbox').first().boundingBox())!;
  for (const n of [1, 0]) {
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expect(current).toHaveCount(n);
  }
  // With the outline open the card is not showing, so the marker brings it back instead.
  await marker.click();
  await page.getByRole('tab', { name: 'Outline' }).click();
  await marker.click();
  await expect(card(page, 2)).toHaveClass(/current/);
  await expect(card(page, 2)).toBeVisible();
});

test('the toolbar stays on one row at any width; the rest goes under More', async ({ page }) => {
  await openDemo(page);
  const bar = page.locator('.toolbar');
  const layout = () => bar.evaluate((el) => ({
    height: el.clientHeight, over: el.scrollWidth - el.clientWidth,
    x: [...el.children].filter((c) => !['more', 'lens'].includes((c as HTMLElement).dataset.group!)).map((c) => Math.round(c.getBoundingClientRect().x)),
  }));
  await page.setViewportSize({ width: 1900, height: 800 });
  await expect(page.locator('.toolbar > .find')).toBeVisible();
  const { height } = await layout();
  for (const width of [1900, 1500, 1400, 1280, 1100, 900, 700, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(100);
    const off = await layout();
    expect(off.over, `width ${width}`).toBeLessThanOrEqual(0);
    expect(off.height, `width ${width}`).toBeLessThanOrEqual(height);
    // Turning the lens on moves nothing else.
    await page.locator('#viewerContainer').focus();
    await page.keyboard.press('l');
    await expect(page.locator('.lens-tools')).toHaveCount(1);
    const on = await layout();
    expect(on.over, `lens, width ${width}`).toBeLessThanOrEqual(0);
    if (width !== 1900) expect(on.x, `lens, width ${width}`).toEqual(off.x);
    await page.keyboard.press('l');
  }
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.keyboard.press('l');
  await page.getByRole('button', { name: 'More tools' }).click();
  await page.locator('#tool-menu').getByLabel('Lens shape').selectOption('strip');
  await page.keyboard.press('Escape');
  await expect(page.locator('#tool-menu')).toBeHidden();
  // Ctrl+F reaches the find box wherever it is.
  await page.keyboard.press('Control+f');
  await expect(page.locator('#findInput')).toBeFocused();
  await page.keyboard.type('comment');
  await expect(page.locator('.find .muted')).toContainText('of');
  await expect(page.locator('#findInput')).toBeFocused();
});

test('settings: sliders and rows stay put while a value changes', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const size = page.getByLabel('Size', { exact: true }).first();
  const next = page.getByLabel('Line height', { exact: true });
  const before = [await size.boundingBox(), await next.boundingBox()];
  await size.focus();
  await page.keyboard.press('End');
  expect([await size.boundingBox(), await next.boundingBox()]).toEqual(before);
  await page.getByRole('button', { name: 'Reset size' }).first().click();
  await expect(size).toHaveValue('1.125');
  await expect(size).toBeFocused();
});
