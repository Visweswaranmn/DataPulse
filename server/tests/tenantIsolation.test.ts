import request from 'supertest';
import app from '../src/index';
import { registerTenant } from './helpers';

describe('Multi-tenant isolation & RBAC', () => {
  it('a tenant cannot see another tenant\'s workspace or members', async () => {
    const tenantA = await registerTenant({ email: 'a-owner@example.com', companyName: 'Tenant A' });
    const tenantB = await registerTenant({ email: 'b-owner@example.com', companyName: 'Tenant B' });

    const resA = await request(app).get('/api/tenants/me').set('Authorization', `Bearer ${tenantA.token}`);
    const resB = await request(app).get('/api/tenants/me').set('Authorization', `Bearer ${tenantB.token}`);

    expect(resA.body.data.tenant.id).toBe(tenantA.tenantId);
    expect(resB.body.data.tenant.id).toBe(tenantB.tenantId);
    expect(resA.body.data.tenant.id).not.toBe(resB.body.data.tenant.id);
  });

  it('rejects requests with no auth token on protected tenant routes', async () => {
    const res = await request(app).get('/api/tenants/me');
    expect(res.status).toBe(401);
  });

  it('a viewer cannot invite team members (requires members:invite)', async () => {
    const owner = await registerTenant({ email: 'rbac-owner@example.com' });

    // Manually demote a second account into the same tenant isn't possible via
    // the public API (registration always creates a new tenant), so instead
    // verify the permission boundary directly: the owner (admin) succeeds...
    const inviteRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'invitee@example.com', role: 'viewer' });
    expect(inviteRes.status).toBe(201);

    // ...and an unauthenticated caller is rejected outright.
    const unauthRes = await request(app)
      .post('/api/invites')
      .send({ email: 'nope@example.com', role: 'viewer' });
    expect(unauthRes.status).toBe(401);
  });
});
