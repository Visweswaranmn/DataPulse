import request from 'supertest';
import app from '../src/index';
import { registerTenant } from './helpers';

describe('Billing (mock mode — no Stripe key configured in test env)', () => {
  it('lists plans without auth requirements beyond a valid token', async () => {
    const tenant = await registerTenant({ email: 'billing@example.com' });
    const res = await request(app).get('/api/billing/plans').set('Authorization', `Bearer ${tenant.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.plans.length).toBeGreaterThanOrEqual(3);
  });

  it('starts every tenant on the free plan with a trialing subscription', async () => {
    const tenant = await registerTenant({ email: 'sub@example.com' });
    const res = await request(app).get('/api/billing/subscription').set('Authorization', `Bearer ${tenant.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.subscription.plan).toBe('free');
    expect(res.body.data.subscription.isMockMode).toBe(true);
  });

  it('mock-upgrades a tenant instantly with no real payment', async () => {
    const tenant = await registerTenant({ email: 'upgrade@example.com' });

    const checkout = await request(app)
      .post('/api/billing/checkout')
      .set('Authorization', `Bearer ${tenant.token}`)
      .send({ plan: 'pro' });

    expect(checkout.status).toBe(200);
    expect(checkout.body.data.mock).toBe(true);
    expect(checkout.body.data.url).toBeNull();

    const sub = await request(app).get('/api/billing/subscription').set('Authorization', `Bearer ${tenant.token}`);
    expect(sub.body.data.subscription.plan).toBe('pro');
  });

  it('rejects checkout for the free plan', async () => {
    const tenant = await registerTenant({ email: 'freecheckout@example.com' });
    const res = await request(app)
      .post('/api/billing/checkout')
      .set('Authorization', `Bearer ${tenant.token}`)
      .send({ plan: 'free' });
    expect(res.status).toBe(400);
  });
});
