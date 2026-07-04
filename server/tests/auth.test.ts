import request from 'supertest';
import app from '../src/index';
import { registerTenant } from './helpers';

describe('Auth', () => {
  it('registers a new tenant + owner user and returns a token', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Ada Lovelace',
      email: 'ada@example.com',
      companyName: 'Analytical Engines',
      password: 'Passw0rd!23',
      confirmPassword: 'Passw0rd!23',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user.role).toBe('admin');
    expect(res.body.data.user.isSuperAdmin).toBe(false);
  });

  it('rejects registration with mismatched passwords', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Bad Input', email: 'bad@example.com', companyName: 'Bad Co',
      password: 'Passw0rd!23', confirmPassword: 'somethingElse',
    });
    expect(res.status).toBe(400);
  });

  it('logs in with correct credentials and rejects wrong password', async () => {
    const tenant = await registerTenant({ email: 'login@example.com' });

    const ok = await request(app).post('/api/auth/login').send({
      email: tenant.email, password: 'Passw0rd!23',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.token).toEqual(expect.any(String));

    const bad = await request(app).post('/api/auth/login').send({
      email: tenant.email, password: 'wrong-password',
    });
    expect(bad.status).toBe(401);
  });

  it('rejects /me without a token and accepts it with one', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const tenant = await registerTenant({ email: 'me@example.com' });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${tenant.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('me@example.com');
  });
});
