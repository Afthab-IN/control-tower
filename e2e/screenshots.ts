import { expect, test } from '@playwright/test';

const OUT = 'docs/screenshots';

test('capture README screenshots', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('score-soc2')).toBeVisible();
  await page.getByRole('button', { name: 'Hide this panel' }).click();
  await page.screenshot({ path: `${OUT}/overview.png` });

  await page.goto('/frameworks/hipaa');
  await expect(page.getByTestId('fw-score')).toBeVisible();
  await page.screenshot({ path: `${OUT}/hipaa-readiness.png` });

  await page.goto('/risks');
  await expect(page.getByTestId('risk-table')).toBeVisible();
  await page.screenshot({ path: `${OUT}/risk-register.png` });

  await page.goto('/log');
  // Show the tamper demo: alter a recent entry, verify, and capture the pinpointed row.
  await page.getByText('Demonstrate tamper detection').click();
  await page.getByLabel('Entry #').selectOption('26');
  await page.getByRole('button', { name: 'Alter entry text' }).click();
  await page.getByRole('button', { name: 'Verify integrity' }).click();
  await expect(page.getByTestId('verify-panel')).toContainText('Tampering at #26');
  for (const b of await page.getByRole('button', { name: 'Dismiss' }).all()) await b.click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${OUT}/activity-log.png` });
});
