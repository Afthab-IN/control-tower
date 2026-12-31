import { expect, test, type Page } from '@playwright/test';

async function ready(page: Page, path = '/') {
  await page.goto(path);
  await expect(page.locator('main h1').first()).toBeVisible();
}

async function actAs(page: Page, label: string) {
  await page.getByLabel('Acting as').selectOption({ label });
}

test('overview shows computed readiness for all four frameworks', async ({ page }) => {
  await ready(page);
  await expect(page.getByRole('heading', { name: 'Control outlook.' })).toBeVisible();
  for (const fw of ['soc2', 'hipaa', 'iso27001', 'csf']) {
    await expect(page.getByTestId(`score-${fw}`)).toContainText('%');
  }
  await expect(page.getByText('Start here')).toBeVisible();
});

test('refreshing expired evidence fixes a control and raises the SOC 2 score', async ({ page }) => {
  await ready(page, '/frameworks/soc2');
  const before = Number((await page.getByTestId('fw-score').innerText()).replace(/\D/g, ''));

  await page.goto('/controls/CL-AC-03');
  await expect(page.getByTestId('control-status')).toContainText('Partial');
  const expiredRow = page.getByRole('row').filter({ hasText: 'Expired' }).first();
  await expiredRow.getByRole('button', { name: 'Refresh' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save refresh' }).click();
  await expect(page.getByTestId('control-status')).toContainText('Implemented');

  await page.getByRole('link', { name: 'Readiness' }).click();
  await page.getByRole('link', { name: /SOC 2/ }).first().click();
  const after = Number((await page.getByTestId('fw-score').innerText()).replace(/\D/g, ''));
  expect(after).toBeGreaterThan(before);
});

test('external auditor is read-only but can raise a PBC request', async ({ page }) => {
  await ready(page, '/controls');
  await actAs(page, 'Helen Vasquez');
  await expect(page.getByRole('button', { name: 'Add evidence' })).toHaveCount(0);

  await page.goto('/controls/CL-AC-05');
  await expect(page.getByRole('button', { name: 'Refresh' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Record test' })).toHaveCount(0);

  await page.goto('/audit');
  await expect(page.getByTestId('role-help')).toContainText('External Auditor');
  await page.getByRole('button', { name: 'New request' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('What do you need?').fill('Firewall rule review sign-off for all sites');
  await dlg.locator('select[name=control]').selectOption({ label: 'CL-NS-01 Perimeter firewalls' });
  await dlg.getByRole('button', { name: 'Raise request' }).click();
  await expect(
    page.getByRole('heading', { name: 'Firewall rule review sign-off for all sites' }),
  ).toBeVisible();
  await expect(page.locator('main').getByText('Assigned to').locator('..')).toContainText('Daniel Osei');
});

test('changes sync live between an admin tab and an auditor tab', async ({ context }) => {
  const admin = await context.newPage();
  await ready(admin, '/audit');
  const auditor = await context.newPage();
  await ready(auditor, '/audit?as=auditor');
  await expect(auditor.getByTestId('role-help')).toContainText('External Auditor');

  await auditor.getByRole('button', { name: 'New request' }).click();
  await auditor
    .getByRole('dialog')
    .getByLabel('What do you need?')
    .fill('Live sync request from the auditor');
  await auditor.getByRole('dialog').getByRole('button', { name: 'Raise request' }).click();

  await expect(admin.getByRole('link', { name: 'Live sync request from the auditor' })).toBeVisible();
  await expect(admin.getByRole('status').filter({ hasText: 'in another tab' })).toBeVisible();
  // The admin tab keeps its own role.
  await expect(admin.getByTestId('role-help')).toContainText('Compliance Admin');
});

test('activity log detects tampering and pinpoints the entry', async ({ page }) => {
  await ready(page, '/log');
  await page.getByRole('button', { name: 'Verify integrity' }).click();
  await expect(page.getByTestId('verify-panel')).toContainText('Chain intact');

  await page.getByText('Demonstrate tamper detection').click();
  await page.getByLabel('Entry #').selectOption('3');
  await page.getByRole('button', { name: 'Alter entry text' }).click();
  await page.getByRole('button', { name: 'Verify integrity' }).click();
  await expect(page.getByTestId('verify-panel')).toContainText('Tampering at #3');
  await expect(page.locator('tr.tampered')).toHaveCount(1);
});

test('clicking a heat map cell filters the risk list', async ({ page }) => {
  await ready(page, '/risks');
  await page.getByRole('button', { name: 'Inherent' }).click();
  const cell = page.getByTestId('heat-4-5');
  const label = (await cell.getAttribute('aria-label')) ?? '';
  const expected = Number(/: (\d+) risk/.exec(label)?.[1] ?? '0');
  expect(expected).toBeGreaterThan(0);
  await cell.click();
  await expect(page.getByTestId('risk-table').locator('tbody tr')).toHaveCount(expected);
  await page.getByRole('button', { name: 'Clear cell filter' }).click();
  await expect(page.getByTestId('risk-table').locator('tbody tr')).toHaveCount(14);
});

test('evidence accepts a small file attachment stored in the browser', async ({ page }) => {
  await ready(page, '/controls/CL-AC-05');
  const input = page.locator('input[type=file][data-testid^="attach-"]').first();
  await input.setInputFiles({
    name: 'mfa-report.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('user,mfa\nalice,yes\n'),
  });
  await expect(page.getByRole('button', { name: 'mfa-report.csv' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'mfa-report.csv' }).click();
  expect((await download).suggestedFilename()).toBe('mfa-report.csv');
});

test('auditor report verifies the log and exports the control matrix', async ({ page }) => {
  await ready(page, '/report');
  await expect(page.getByTestId('report-integrity')).toContainText('hash chain verified');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Control matrix CSV' }).click();
  expect((await download).suggestedFilename()).toMatch(/^cedarline-control-matrix-\d{4}-\d{2}-\d{2}\.csv$/);
});

test('mobile layout opens navigation from the menu button', async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  await ready(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Risk register' }).click();
  await expect(page.getByRole('heading', { name: 'Risk register' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await ctx.close();
});

test('runs under the production Content-Security-Policy without violations or console errors', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  const res = await page.goto('/');
  expect(res?.headers()['content-security-policy']).toContain("script-src 'self'");
  await expect(page.getByTestId('score-soc2')).toBeVisible();
  for (const path of [
    '/operational-overview',
    '/controls',
    '/controls/CL-AC-03',
    '/frameworks',
    '/frameworks/iso27001',
    '/crosswalk',
    '/evidence',
    '/risks',
    '/audit',
    '/calendar',
    '/log',
    '/report',
    '/about',
  ]) {
    await page.goto(path);
    await expect(page.locator('main h1').first()).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test('control forecast supports keyboard filtering, inspection, and a zero-day scenario', async ({
  page,
}) => {
  await ready(page);
  const slider = page.getByRole('slider', { name: 'Forecast horizon in days' });
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(slider).toHaveValue('0');
  const firstStrand = page.locator('.sg-hit[tabindex="0"]');
  await expect(firstStrand).toHaveCount(1);
  const firstLabel = await firstStrand.getAttribute('aria-label');
  await firstStrand.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.sg-hit[tabindex="0"]')).not.toHaveAttribute('aria-label', firstLabel!);
  await expect(page.locator('.sg-hit[tabindex="0"]')).toBeFocused();
  await page.getByRole('button', { name: 'Inventory', exact: true }).click();
  await page.getByRole('textbox', { name: 'Find a control' }).fill('CL-AC-03');
  const control = page.locator('.sg-inventory-tiles button');
  await expect(control).toHaveCount(1);
  await control.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Quarterly user access reviews' })).toBeVisible();
  await expect(page.locator('.sg-inspector')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(control).toBeFocused();
  await slider.focus();
  await page.keyboard.press('End');
  await expect(slider).toHaveValue('90');
});

test('375px touch navigation and core workspaces fit the viewport', async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  await ready(page);
  await expect(page.locator('.sg-tile-detail').first()).toBeVisible();
  const mobileControl = page.locator('.sg-inventory-tiles button').first();
  expect((await mobileControl.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await mobileControl.tap();
  await expect(page.locator('.sg-inspector')).toBeVisible();
  await page.getByRole('button', { name: 'Close inspector' }).tap();
  await expect(page.getByLabel('As of')).toBeVisible();
  await page.getByLabel('As of').selectOption('30');
  await expect(page.getByLabel('As of')).toHaveValue('30');
  await page.getByLabel('As of').selectOption('0');
  await page.getByRole('button', { name: 'Menu' }).tap();
  const link = page.getByRole('link', { name: 'Risk register' });
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await link.tap();
  await expect(page.getByRole('heading', { name: 'Risk register' })).toBeVisible();
  for (const path of [
    '/',
    '/controls',
    '/frameworks',
    '/frameworks/hipaa',
    '/frameworks/iso27001',
    '/crosswalk',
    '/evidence',
    '/risks',
    '/calendar',
    '/audit',
    '/log',
    '/report',
    '/about',
  ]) {
    await ready(page, path);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= 375 && innerWidth === 375),
      path,
    ).toBe(true);
  }
  await ctx.close();
});

test('auditor report remains printable', async ({ page }) => {
  await ready(page, '/report');
  await expect(page.getByTestId('report-integrity')).toContainText('hash chain verified');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('header.bar')).toBeHidden();
  const pdf = await page.pdf({ format: 'A4' });
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  expect(pdf.length).toBeGreaterThan(10000);
});
