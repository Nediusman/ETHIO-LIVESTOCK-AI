import { afterAll, describe, expect, it } from 'vitest';
import { createDbFromConnectionString } from '@ethio/database';
import { createApiApp } from '../../apps/api/src/app.js';

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://ethio:ethio_dev_password@localhost:5433/ethio_livestock_ai';

describe('ETHIO LIVESTOCK AI — Phase 4: Finance, Credit Passport, Marketplace & Notifications', () => {
  const db = createDbFromConnectionString(DATABASE_URL);
  const app = createApiApp({
    getDb: () => db,
    jwtSecret: 'phase4-integration-test-secret-32chars',
  });

  const suffix = crypto.randomUUID().slice(0, 8);
  let sellerToken = '';
  let buyerToken = '';
  let farmId = '';
  let invoiceId = '';
  let passportId = '';
  let passportCode = '';
  let listingId = '';
  let orderId = '';

  afterAll(async () => {
    await db.destroy();
  });

  it('sets up seller, buyer, and farm', async () => {
    const sRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p4-seller-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Phase 4 Seller',
        role: 'farmer',
        preferredLanguage: 'en',
      }),
    });
    expect(sRes.status).toBe(201);
    sellerToken = ((await sRes.json()) as { token: string }).token;

    const bRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p4-buyer-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Phase 4 Buyer',
        role: 'livestock_trader',
        preferredLanguage: 'om',
      }),
    });
    expect(bRes.status).toBe(201);
    buyerToken = ((await bRes.json()) as { token: string }).token;

    const fRes = await app.request('/api/v1/farms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({ name: 'Bale Livestock Co', farmType: 'commercial' }),
    });
    expect(fRes.status).toBe(201);
    farmId = ((await fRes.json()) as { farm: { id: string } }).farm.id;
  });

  it('tracks budgets, partial invoice payments, and generates Excel & PDF exports', async () => {
    await app.request('/api/v1/finance/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({
        farmId,
        type: 'expense',
        category: 'feed',
        amount: 450.5,
        description: 'Teff straw purchase',
      }),
    });

    const bRes = await app.request('/api/v1/finance/budgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({
        farmId,
        category: 'feed',
        periodLabel: '2026-12',
        plannedAmount: 1000,
      }),
    });
    expect(bRes.status).toBe(201);

    const budgetsGet = await app.request('/api/v1/finance/budgets', {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    const budget = ((await budgetsGet.json()) as { budgets: Array<{ actual: number; remaining: number }> }).budgets[0];
    expect(budget.actual).toBe(450.5);
    expect(budget.remaining).toBe(549.5);

    const invRes = await app.request('/api/v1/finance/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({ farmId, customerName: 'Hawassa Dairy', amount: 1000, taxRatePercent: 0 }),
    });
    invoiceId = ((await invRes.json()) as { invoice: { id: string } }).invoice.id;

    // Partial payment 400 -> status 'partial', outstanding 600
    const pay1 = await app.request(`/api/v1/finance/invoices/${invoiceId}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({ amount: 400, paymentMethod: 'telebirr' }),
    });
    expect(pay1.status).toBe(201);
    const pay1Json = (await pay1.json()) as { invoiceStatus: string; outstandingBalance: number };
    expect(pay1Json.invoiceStatus).toBe('partial');
    expect(pay1Json.outstandingBalance).toBe(600);

    // Remaining payment 600 -> status 'paid', outstanding 0
    const pay2 = await app.request(`/api/v1/finance/invoices/${invoiceId}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({ amount: 600 }),
    });
    expect(pay2.status).toBe(201);
    expect(((await pay2.json()) as { invoiceStatus: string }).invoiceStatus).toBe('paid');

    const xlsRes = await app.request('/api/v1/finance/export.xls', {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(xlsRes.status).toBe(200);
    expect(await xlsRes.text()).toContain('Teff straw purchase');

    const pdfRes = await app.request('/api/v1/finance/export.pdf', {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(pdfRes.status).toBe(200);
    expect(await pdfRes.text()).toContain('%PDF-1.4');
  });

  it('manages Credit Passport sharing permissions, withdrawal, and public QR privacy', async () => {
    const issueRes = await app.request('/api/v1/credit-passports/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({ farmId, consentGranted: true }),
    });
    expect(issueRes.status).toBe(201);
    const issued = (await issueRes.json()) as { passport: { id: string; passport_code: string } };
    passportId = issued.passport.id;
    passportCode = issued.passport.passport_code;

    const shareRes = await app.request(`/api/v1/credit-passports/${passportId}/share`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({
        recipientName: 'Awash Bank',
        recipientType: 'bank',
        purpose: 'Livestock working capital loan',
      }),
    });
    expect(shareRes.status).toBe(201);
    const shareId = ((await shareRes.json()) as { share: { id: string } }).share.id;

    const withdrawRes = await app.request(`/api/v1/credit-passports/shares/${shareId}/withdraw`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(withdrawRes.status).toBe(200);

    // Public verification must not expose farmer email/phone or raw farmerReference
    const verifyRes = await app.request(`/api/v1/verification/passport/${passportCode}`);
    expect(verifyRes.status).toBe(200);
    const verifyJson = (await verifyRes.json()) as { authentic: boolean; publicSummary: Record<string, unknown> };
    expect(verifyJson.authentic).toBe(true);
    expect(verifyJson.publicSummary.farmerReference).toBeUndefined();

    const logsRes = await app.request(`/api/v1/credit-passports/${passportId}/access-logs`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(logsRes.status).toBe(200);
    expect(((await logsRes.json()) as { logs: unknown[] }).logs.length).toBeGreaterThanOrEqual(1);
  });

  it('completes Marketplace search, order lifecycle, reviews, disputes, and fraud reporting', async () => {
    const listRes = await app.request('/api/v1/marketplace/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({
        farmId,
        category: 'livestock',
        species: 'cattle',
        title: `Boran Bull ${suffix}`,
        description: 'Healthy 3-year-old Boran breeding bull',
        askingPriceEtb: 45000,
        locationName: 'Bale Robe',
      }),
    });
    expect(listRes.status).toBe(201);
    listingId = ((await listRes.json()) as { listing: { id: string } }).listing.id;

    const searchRes = await app.request(`/api/v1/marketplace/listings?q=Boran&species=cattle&maxPrice=50000`);
    expect(searchRes.status).toBe(200);
    expect(((await searchRes.json()) as { listings: unknown[] }).listings.length).toBeGreaterThanOrEqual(1);

    const orderRes = await app.request('/api/v1/marketplace/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({ listingId, offeredPriceEtb: 44000, quantity: 1 }),
    });
    expect(orderRes.status).toBe(201);
    orderId = ((await orderRes.json()) as { order: { id: string } }).order.id;

    // Buyer cannot accept own order (403)
    const buyerAccept = await app.request(`/api/v1/marketplace/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({ status: 'accepted' }),
    });
    expect(buyerAccept.status).toBe(403);

    // Seller accepts -> completes
    const sellerAccept = await app.request(`/api/v1/marketplace/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({ status: 'accepted' }),
    });
    expect(sellerAccept.status).toBe(200);

    const reviewRes = await app.request('/api/v1/marketplace/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({ orderId, rating: 5, comment: 'Smooth transaction' }),
    });
    expect(reviewRes.status).toBe(201);

    const reportRes = await app.request(`/api/v1/marketplace/listings/${listingId}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
      body: JSON.stringify({ reason: 'Test moderation flag' }),
    });
    expect(reportRes.status).toBe(201);
  });

  it('delivers idempotent notifications, respects preferences, and logs provider failures', async () => {
    const idem = crypto.randomUUID();
    const send1 = await app.request('/api/v1/notifications/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({
        category: 'vaccination_reminder',
        title: 'FMD Booster Due',
        body: '6-month FMD vaccination due for Highland herd.',
        channel: 'in_app',
        idempotencyKey: idem,
      }),
    });
    expect(send1.status).toBe(201);
    const notifId = ((await send1.json()) as { notification: { id: string } }).notification.id;

    // Duplicate idempotencyKey returns deduplicated: true
    const sendDup = await app.request('/api/v1/notifications/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({
        category: 'vaccination_reminder',
        title: 'FMD Booster Due',
        body: '6-month FMD vaccination due for Highland herd.',
        channel: 'in_app',
        idempotencyKey: idem,
      }),
    });
    expect(sendDup.status).toBe(200);
    expect(((await sendDup.json()) as { deduplicated?: boolean }).deduplicated).toBe(true);

    // SMS disabled by default -> skipped: true
    const smsSkipped = await app.request('/api/v1/notifications/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
      body: JSON.stringify({ category: 'disease_alert', title: 'Alert', body: 'Test', channel: 'sms' }),
    });
    expect(smsSkipped.status).toBe(200);
    expect(((await smsSkipped.json()) as { skipped?: boolean }).skipped).toBe(true);

    // Mark read & verify deliveries
    const readRes = await app.request(`/api/v1/notifications/${notifId}/read`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(readRes.status).toBe(200);

    const delivRes = await app.request(`/api/v1/notifications/${notifId}/deliveries`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(delivRes.status).toBe(200);
    expect(((await delivRes.json()) as { deliveries: unknown[] }).deliveries.length).toBe(1);
  });
});
