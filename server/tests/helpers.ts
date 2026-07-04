import request from 'supertest';
import app from '../src/index';

export interface RegisteredTenant {
  token: string;
  userId: string;
  tenantId: string;
  email: string;
}

let counter = 0;

export const registerTenant = async (overrides: Partial<{
  fullName: string; email: string; companyName: string; password: string;
}> = {}): Promise<RegisteredTenant> => {
  counter += 1;
  const password = overrides.password ?? 'Passw0rd!23';
  const res = await request(app).post('/api/auth/register').send({
    fullName:        overrides.fullName ?? `Test User ${counter}`,
    email:           overrides.email ?? `user${counter}@example.com`,
    companyName:     overrides.companyName ?? `Company ${counter}`,
    password,
    confirmPassword: password,
  });

  if (res.status !== 201) {
    throw new Error(`registerTenant failed: ${res.status} ${JSON.stringify(res.body)}`);
  }

  return {
    token:    res.body.data.token,
    userId:   res.body.data.user.id,
    tenantId: res.body.data.user.tenantId,
    email:    res.body.data.user.email,
  };
};
