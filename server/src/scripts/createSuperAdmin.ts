// One-off CLI script: creates (or promotes) the platform super admin account.
// Usage: npm run seed:admin -- --email=owner@example.com --password=secret123 --name="Platform Owner"
// Super admins still need a tenantId (schema requirement) so a dedicated
// "Platform" tenant is created to hold them — it never appears in the
// regular tenant directory's customer-facing flows.
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/db';
import User from '../models/User.model';
import Tenant, { generateSlug } from '../models/Tenant.model';
import logger from '../utils/logger';

const arg = (name: string, fallback?: string): string | undefined => {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
};

const run = async () => {
  const email    = arg('email');
  const password = arg('password');
  const fullName = arg('name', 'Platform Admin');

  if (!email || !password) {
    logger.error('Usage: npm run seed:admin -- --email=you@example.com --password=secret123 [--name="Your Name"]');
    process.exit(1);
  }
  if (password.length < 8) {
    logger.error('Password must be at least 8 characters');
    process.exit(1);
  }

  await connectDB();

  // password is `select: false` on the schema — without +password here, the
  // loaded document has no password field, so the pre('validate') hook
  // below (which requires a password OR a linked OAuth provider) incorrectly
  // rejects the save for any password-based user being promoted.
  const existing = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (existing) {
    existing.isSuperAdmin = true;
    await existing.save();
    logger.info(`Promoted existing user ${email} to super admin.`);
    await mongoose.disconnect();
    process.exit(0);
  }

  const slugBase = generateSlug('Platform');
  let slug = slugBase;
  let counter = 1;
  while (await Tenant.exists({ slug })) slug = `${slugBase}-${counter++}`;

  const tenant = new Tenant({
    name: 'Platform',
    slug,
    ownerId: new mongoose.Types.ObjectId(),
    plan: 'enterprise',
  });
  await tenant.save();

  const user = new User({
    tenantId: tenant._id,
    fullName,
    email,
    password,
    role: 'admin',
    isActive: true,
    isEmailVerified: true,
    isSuperAdmin: true,
  });
  await user.save();

  tenant.ownerId = user._id;
  tenant.members.push({ userId: user._id, role: 'admin', joinedAt: new Date() });
  await tenant.save();

  logger.info(`Super admin created: ${email}`);
  await mongoose.disconnect();
  process.exit(0);
};

run().catch((err) => {
  logger.error('Failed to create super admin:', err);
  process.exit(1);
});
