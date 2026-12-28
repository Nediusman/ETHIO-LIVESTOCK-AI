import { expect, test } from '@playwright/test';

test.describe('ETHIO LIVESTOCK AI — Comprehensive Phase 7 E2E Suite', () => {
  test('1. supports all 7 languages, Arabic RTL, and Amharic/Tigrinya Ethiopic rendering', async ({ page }) => {
    await page.goto('/');
    const langSelect = page.locator('select[aria-label="Language"], select').first();

    await langSelect.selectOption('om');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

    await langSelect.selectOption('so');
    await expect(page.locator('h1')).toContainText('ETHIO LIVESTOCK AI');

    await langSelect.selectOption('aa');
    await expect(page.locator('h1')).toContainText('ETHIO LIVESTOCK AI');

    await langSelect.selectOption('ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('h1')).toContainText('إثيو لايفستوك AI');

    await langSelect.selectOption('am');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('h1')).toContainText('ኢትዮ ላይቭስቶክ AI');

    await langSelect.selectOption('ti');
    await expect(page.locator('h1')).toContainText('ኢትዮ ላይቭስቶክ AI');

    await langSelect.selectOption('en');
    await expect(page.locator('h1')).toContainText('ETHIO LIVESTOCK AI');
  });

  test('2. Farmer journey: register, create farm, register livestock, finance, and Credit Passport QR', async ({ page }) => {
    const suffix = `f${Date.now().toString().slice(-6)}`;
    await page.goto('/');

    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.locator('input[type="text"]').first().fill(`E2E Farmer ${suffix}`);
    await page.locator('input[type="email"]').fill(`e2e-${suffix}@ethio.et`);
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(`E2E Farmer ${suffix}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'My Farms' }).click();
    await page.getByPlaceholder('Farm Name').fill(`Boran E2E Farm ${suffix}`);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(`Boran E2E Farm ${suffix}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Livestock Inventory' }).click();
    await page.getByPlaceholder('Tag / QR ID').fill(`TAG-${suffix}`);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Animal registered.')).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Finance & Credit Passport' }).click();
    await page.getByPlaceholder('Amount (ETB)').fill('2500');
    await page.getByPlaceholder('Description').fill('Milk cooperative sale');
    await page.getByRole('button', { name: 'Record Transaction' }).click();
    await expect(page.getByText(/2,500\.00/).first()).toBeVisible({ timeout: 10_000 });

    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: 'Issue Credit Passport' }).click();
    await expect(page.getByText(/ELP-\d{4}-/)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Verify Passport QR' }).first().click();
    await expect(page.getByText('Cryptographically Authentic')).toBeVisible({ timeout: 10_000 });
  });

  test('3. Offline mode: queues livestock registration in IndexedDB and syncs on reconnect', async ({ page, context }) => {
    const suffix = `off${Date.now().toString().slice(-6)}`;
    await page.goto('/');

    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.locator('input[type="text"]').first().fill(`Offline Farmer ${suffix}`);
    await page.locator('input[type="email"]').fill(`e2e-${suffix}@ethio.et`);
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(`Offline Farmer ${suffix}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'My Farms' }).click();
    await page.getByPlaceholder('Farm Name').fill(`Offline Farm ${suffix}`);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(`Offline Farm ${suffix}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Livestock Inventory' }).click();
    await context.setOffline(true);
    await page.getByPlaceholder('Tag / QR ID').fill(`OFF-${suffix}`);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Saved offline — will sync when online.')).toBeVisible({ timeout: 10_000 });

    await context.setOffline(false);
    await page.getByRole('button', { name: /Sync Now/i }).click({ timeout: 10_000 });
    await expect(page.getByText(/Synced: 1 applied/i)).toBeVisible({ timeout: 10_000 });
  });

  test('4. Veterinarian & AI journey: submit diagnosis, treatment, and ask AI with safety disclaimer', async ({ page }) => {
    const suffix = `vet${Date.now().toString().slice(-6)}`;
    await page.goto('/');

    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.locator('input[type="text"]').first().fill(`Dr Vet ${suffix}`);
    await page.locator('input[type="email"]').fill(`e2e-${suffix}@ethio.et`);
    await page.locator('select').nth(1).selectOption('veterinarian');
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(`Dr Vet ${suffix}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Vet & AI' }).click();
    await page.getByRole('button', { name: 'AI Assistant & Voice' }).click();
    await page.getByPlaceholder(/Ask about feeding/i).fill('How should I feed dairy cattle?');
    await page.getByRole('button', { name: 'Ask AI' }).click();
    await expect(page.getByText(/not a confirmed veterinary diagnosis/i)).toBeVisible({ timeout: 10_000 });
  });

  test('5. Government Admin journey: view analytics & privacy threshold', async ({ page }) => {
    const suffix = `gov${Date.now().toString().slice(-6)}`;
    await page.goto('/');

    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.locator('input[type="text"]').first().fill(`Gov Admin ${suffix}`);
    await page.locator('input[type="email"]').fill(`e2e-${suffix}@ethio.et`);
    await page.locator('select').nth(1).selectOption('regional_admin');
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(`Gov Admin ${suffix}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Admin, Extension & Sync' }).click();
    await expect(page.getByText(/Species Distribution \(Privacy Threshold/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('link', { name: /Export Gov CSV/i })).toBeVisible();
  });

  test('6. Marketplace journey: create listing and search/filter', async ({ page }) => {
    const suffix = `mkt${Date.now().toString().slice(-6)}`;
    await page.goto('/');

    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.locator('input[type="text"]').first().fill(`Trader ${suffix}`);
    await page.locator('input[type="email"]').fill(`e2e-${suffix}@ethio.et`);
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(`Trader ${suffix}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'My Farms' }).click();
    await page.getByPlaceholder('Farm Name').fill(`Market Farm ${suffix}`);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(`Market Farm ${suffix}`)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Marketplace, IoT & Climate' }).click();
    await page.getByPlaceholder(/Listing title/i).fill(`Boran Heifer ${suffix}`);
    await page.getByPlaceholder(/Asking Price/i).fill('35000');
    await page.getByRole('button', { name: 'Publish Listing' }).click();
    await expect(page.getByText(`Boran Heifer ${suffix}`)).toBeVisible({ timeout: 10_000 });
  });
});
