import request from 'supertest';
import app from '../src/index';
import { registerTenant } from './helpers';

describe('Audit logging', () => {
  it('records an audit entry when an admin updates workspace settings', async () => {
    const tenant = await registerTenant({ email: 'audit@example.com' });

    const update = await request(app)
      .patch('/api/tenants/me')
      .set('Authorization', `Bearer ${tenant.token}`)
      .send({ name: 'Renamed Co' });
    expect(update.status).toBe(200);

    const logs = await request(app)
      .get('/api/tenants/me/audit-logs')
      .set('Authorization', `Bearer ${tenant.token}`);

    expect(logs.status).toBe(200);
    expect(logs.body.data.logs.length).toBeGreaterThanOrEqual(1);
    expect(logs.body.data.logs[0].action).toBe('workspace.updated');
  });

  it('records billing.plan_changed on a mock checkout', async () => {
    const tenant = await registerTenant({ email: 'auditbilling@example.com' });

    await request(app)
      .post('/api/billing/checkout')
      .set('Authorization', `Bearer ${tenant.token}`)
      .send({ plan: 'pro' });

    const logs = await request(app)
      .get('/api/tenants/me/audit-logs')
      .set('Authorization', `Bearer ${tenant.token}`);

    const actions = logs.body.data.logs.map((l: { action: string }) => l.action);
    expect(actions).toContain('billing.plan_changed');
  });
});
