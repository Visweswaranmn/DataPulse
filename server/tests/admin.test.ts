import request from 'supertest';
import app from '../src/index';
import User from '../src/models/User.model';
import { registerTenant } from './helpers';

describe('Platform super admin gating', () => {
  it('blocks a regular tenant admin from /api/admin/* routes', async () => {
    const tenant = await registerTenant({ email: 'notadmin@example.com' });
    const res = await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${tenant.token}`);
    expect(res.status).toBe(403);
  });

  it('blocks unauthenticated requests', async () => {
    const res = await request(app).get('/api/admin/stats');
    expect(res.status).toBe(401);
  });

  it('allows access once isSuperAdmin is set and re-logs in to mint a fresh token', async () => {
    const tenant = await registerTenant({ email: 'willbeadmin@example.com' });

    // isSuperAdmin is baked into the JWT at login time — flipping the DB flag
    // alone isn't enough until the user re-authenticates with a fresh token.
    await User.updateOne({ _id: tenant.userId }, { isSuperAdmin: true });

    const login = await request(app).post('/api/auth/login').send({
      email: 'willbeadmin@example.com', password: 'Passw0rd!23',
    });
    expect(login.body.data.user.isSuperAdmin).toBe(true);

    const stats = await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${login.body.data.token}`);
    expect(stats.status).toBe(200);
    expect(stats.body.data.tenants.total).toBeGreaterThanOrEqual(1);
  });

  it('lets a super admin suspend and reactivate a tenant', async () => {
    const target = await registerTenant({ email: 'target@example.com' });
    const adminAcct = await registerTenant({ email: 'super@example.com' });
    await User.updateOne({ _id: adminAcct.userId }, { isSuperAdmin: true });
    const login = await request(app).post('/api/auth/login').send({ email: 'super@example.com', password: 'Passw0rd!23' });
    const adminToken = login.body.data.token;

    const suspend = await request(app)
      .patch(`/api/admin/tenants/${target.tenantId}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(suspend.status).toBe(200);
    expect(suspend.body.data.tenant.isActive).toBe(false);

    // Suspended tenant's own token should now be rejected by attachTenant
    const blocked = await request(app).get('/api/tenants/me').set('Authorization', `Bearer ${target.token}`);
    expect(blocked.status).toBe(403);

    const activate = await request(app)
      .patch(`/api/admin/tenants/${target.tenantId}/activate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(activate.status).toBe(200);
    expect(activate.body.data.tenant.isActive).toBe(true);
  });
});
