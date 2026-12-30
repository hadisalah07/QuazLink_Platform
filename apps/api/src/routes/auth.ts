import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import prisma from '../prisma';
import { requireAuth } from '../middleware/auth';
import { sendVerificationCodeEmail, sendPasswordResetEmail } from '../services/emailService';
import {
  hashPassword,
  verifyPassword,
  signToken,
  SESSION_COOKIE,
  sessionCookieOptions,
  SESSION_COOKIE_MAX_AGE,
} from '../lib/auth';
import { extractClientIp, resolveGeoLocation } from '../lib/geoip';

const router = Router();

// Basic shape check; real validation lives in the DB unique constraint + bcrypt.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const VERIFY_CODE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

function generateVerifyCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hasEnterpriseCloudAccess(user: {
  email: string;
  role?: string | null;
  subscriptionPlan?: string | null;
  subscriptionExpiresAt?: Date | null;
}): boolean {
  if (user.email.toLowerCase() === 'hadisalah07@gmail.com') return true;
  if ((user.role || '').toLowerCase() === 'admin') return true;
  const plan = (user.subscriptionPlan || 'free').toLowerCase();
  const isEnterprisePlan =
    plan === 'enterprise_cloud' ||
    plan === 'enterprise' ||
    plan === 'cloud' ||
    plan === 'saas_subscription';
  if (!isEnterprisePlan) return false;
  if (user.subscriptionExpiresAt && user.subscriptionExpiresAt.getTime() < Date.now()) {
    return false;
  }
  return true;
}

export function hasActiveSubscription(user: {
  email: string;
  role?: string | null;
  subscriptionPlan?: string | null;
  subscriptionExpiresAt?: Date | null;
}): boolean {
  if (user.email.toLowerCase() === 'hadisalah07@gmail.com') return true;
  if ((user.role || '').toLowerCase() === 'admin') return true;
  const plan = (user.subscriptionPlan || 'free').toLowerCase();
  const isPaidPlan =
    plan === 'starter' ||
    plan === 'business_pro' ||
    plan === 'enterprise_cloud' ||
    plan === 'enterprise' ||
    plan === 'cloud' ||
    plan === 'saas_subscription';
  if (!isPaidPlan) return false;
  if (user.subscriptionExpiresAt && user.subscriptionExpiresAt.getTime() < Date.now()) {
    return false;
  }
  return true;
}

// Only ever expose safe fields to the client — never passwordHash.
function safeUser(user: {
  id: string;
  email: string;
  name: string | null;
  phone?: string | null;
  role?: string;
  subscriptionPlan?: string | null;
  subscriptionExpiresAt?: Date | null;
  country?: string | null;
  city?: string | null;
  countryCode?: string | null;
}) {
  const isSuperAdmin = user.email.toLowerCase() === 'hadisalah07@gmail.com';
  const role = isSuperAdmin ? 'admin' : (user.role || 'user');
  const subscriptionPlan = isSuperAdmin ? 'enterprise_cloud' : (user.subscriptionPlan || 'free');
  const hasEnterpriseCloud = hasEnterpriseCloudAccess({ ...user, role, subscriptionPlan });
  const hasSub = hasActiveSubscription({ ...user, role, subscriptionPlan });
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone ?? null,
    role,
    subscriptionPlan,
    subscriptionExpiresAt: user.subscriptionExpiresAt ? user.subscriptionExpiresAt.toISOString() : null,
    hasEnterpriseCloud,
    hasActiveSubscription: hasSub,
    country: user.country,
    city: user.city,
    countryCode: user.countryCode,
  };
}

function issueSession(res: Response, userId: string) {
  const token = signToken({ userId });
  res.cookie(SESSION_COOKIE, token, {
    ...sessionCookieOptions(),
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
}

// POST /api/auth/signup — open public SaaS registration
router.post('/signup', async (req: Request, res: Response) => {
  try {
    const { email, password, name, phone } = req.body ?? {};
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'A valid email is required.' });
    }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      return res
        .status(400)
        .json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await hashPassword(password);
    const ip = extractClientIp(req);
    const loc = await resolveGeoLocation(ip, req.headers as any);
    const isSuperAdmin = normalizedEmail === 'hadisalah07@gmail.com';
    const cleanPhone = typeof phone === 'string' && phone.trim() ? phone.trim().slice(0, 30) : null;

    const verifyCode = isSuperAdmin ? null : generateVerifyCode();
    const verifyExpiresAt = isSuperAdmin ? null : new Date(Date.now() + VERIFY_CODE_TTL_MS);

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: typeof name === 'string' && name.trim() ? name.trim() : null,
        phone: cleanPhone,
        passwordHash,
        role: isSuperAdmin ? 'admin' : 'user',
        emailVerified: isSuperAdmin ? true : false,
        emailVerifyCode: verifyCode,
        emailVerifyExpiresAt: verifyExpiresAt,
        lastLoginAt: new Date(),
        lastLoginIp: ip,
        country: loc.country,
        city: loc.city,
        countryCode: loc.countryCode,
      },
    });

    if (isSuperAdmin) {
      issueSession(res, user.id);
      return res.status(201).json(safeUser(user));
    }

    if (verifyCode) {
      await sendVerificationCodeEmail({
        to: normalizedEmail,
        name: user.name,
        code: verifyCode,
      }).catch((err) => {
        console.warn('[Auth] Failed to send signup verification email:', err?.message || err);
      });
    }

    return res.status(201).json({
      requiresVerification: true,
      email: normalizedEmail,
      message: 'A 6-digit verification code has been sent to your email.',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    // Same generic message whether the email is unknown, the account has no
    // password set, or the password is wrong — don't leak which.
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isSuperAdmin = normalizedEmail === 'hadisalah07@gmail.com';
    if (!isSuperAdmin && user.emailVerified === false) {
      const now = Date.now();
      const expiresMs = user.emailVerifyExpiresAt ? user.emailVerifyExpiresAt.getTime() : 0;
      const sentRecently =
        user.emailVerifyCode && expiresMs > now && expiresMs - now > VERIFY_CODE_TTL_MS - RESEND_COOLDOWN_MS;

      if (!sentRecently) {
        const freshCode = generateVerifyCode();
        await prisma.user.update({
          where: { id: user.id },
          data: {
            emailVerifyCode: freshCode,
            emailVerifyExpiresAt: new Date(now + VERIFY_CODE_TTL_MS),
          },
        });
        await sendVerificationCodeEmail({
          to: normalizedEmail,
          name: user.name,
          code: freshCode,
        }).catch(() => {});
      }

      return res.status(403).json({
        requiresVerification: true,
        email: normalizedEmail,
        error: 'Please verify your email address. A 6-digit code has been sent to your inbox.',
      });
    }

    // Capture login IP and Geo Location
    const ip = extractClientIp(req);
    resolveGeoLocation(ip, req.headers as any).then(async (loc) => {
      try {
        const isSuperAdmin = normalizedEmail === 'hadisalah07@gmail.com';
        await prisma.user.update({
          where: { id: user.id },
          data: {
            lastLoginAt: new Date(),
            lastLoginIp: ip,
            country: loc.country,
            city: loc.city,
            countryCode: loc.countryCode,
            ...(isSuperAdmin && user.role !== 'admin' ? { role: 'admin' } : {}),
          },
        });
      } catch {}
    }).catch(() => {});

    issueSession(res, user.id);
    res.json(safeUser({ ...user, role: user.role || (normalizedEmail === 'hadisalah07@gmail.com' ? 'admin' : 'user') }));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/verify-email — verify 6-digit OTP and issue session cookie
router.post('/verify-email', async (req: Request, res: Response) => {
  try {
    const { email, code } = req.body ?? {};
    if (typeof email !== 'string' || typeof code !== 'string') {
      return res.status(400).json({ error: 'Email and verification code are required.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const cleanCode = code.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      return res.status(400).json({ error: 'Please enter a valid 6-digit verification code.' });
    }

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      return res.status(400).json({ error: 'Invalid verification code.' });
    }

    if (user.emailVerified) {
      issueSession(res, user.id);
      return res.json(safeUser(user));
    }

    if (!user.emailVerifyCode || user.emailVerifyCode !== cleanCode) {
      return res.status(400).json({ error: 'Incorrect verification code. Please check your email and try again.' });
    }

    if (!user.emailVerifyExpiresAt || user.emailVerifyExpiresAt.getTime() < Date.now()) {
      return res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifyCode: null,
        emailVerifyExpiresAt: null,
        lastLoginAt: new Date(),
      },
    });

    issueSession(res, updated.id);
    return res.json(safeUser(updated));
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/resend-verification — resend a fresh 6-digit OTP with 60s cooldown
router.post('/resend-verification', async (req: Request, res: Response) => {
  try {
    const { email } = req.body ?? {};
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'A valid email is required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user || user.emailVerified) {
      return res.json({ success: true, message: 'If an unverified account exists, a new code has been sent.' });
    }

    const now = Date.now();
    const expiresMs = user.emailVerifyExpiresAt ? user.emailVerifyExpiresAt.getTime() : 0;
    const sentRecently = expiresMs > now && expiresMs - now > VERIFY_CODE_TTL_MS - RESEND_COOLDOWN_MS;
    if (sentRecently) {
      return res.status(429).json({ error: 'Please wait 60 seconds before requesting a new code.' });
    }

    const freshCode = generateVerifyCode();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerifyCode: freshCode,
        emailVerifyExpiresAt: new Date(now + VERIFY_CODE_TTL_MS),
      },
    });

    const mailRes = await sendVerificationCodeEmail({
      to: normalizedEmail,
      name: user.name,
      code: freshCode,
    });
    if (!mailRes.ok) {
      return res.status(500).json({ error: 'Failed to send verification email. Please try again shortly.' });
    }

    return res.json({ success: true, message: 'A new 6-digit verification code has been sent to your email.' });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// Stateless single-use password reset token signed with JWT_SECRET + user.passwordHash
// Automatically invalidates the moment the password changes (no DB migration required).
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

function getResetSecret(passwordHash: string): string {
  const base = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'quazlink-dev-reset-secret';
  return `${base}:${passwordHash}`;
}

function createPasswordResetToken(email: string, passwordHash: string): string {
  const exp = Date.now() + RESET_TOKEN_TTL_MS;
  const sig = crypto
    .createHmac('sha256', getResetSecret(passwordHash))
    .update(`${email}:${exp}`)
    .digest('hex');
  return `${exp}.${sig}`;
}

function verifyPasswordResetToken(email: string, passwordHash: string, token: string): boolean {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  const providedSig = parts[1];
  if (!Number.isFinite(exp) || Date.now() > exp || !providedSig) return false;
  const expectedSig = crypto
    .createHmac('sha256', getResetSecret(passwordHash))
    .update(`${email}:${exp}`)
    .digest('hex');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// POST /api/auth/forgot-password — sends a single-use reset link via Resend
router.post('/forgot-password', async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      const token = createPasswordResetToken(user.email, user.passwordHash || 'oauth');
      const webOrigin = (process.env.WEB_APP_URL || process.env.FRONTEND_URL || 'https://app.quazlink.site').replace(/\/+$/, '');
      const resetUrl = `${webOrigin}/reset-password?email=${encodeURIComponent(user.email)}&token=${encodeURIComponent(token)}`;
      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
      }).catch((err) => {
        console.error('[Auth] Failed to send password reset email:', err?.message || err);
      });
    }

    // Always return generic success to prevent email enumeration
    return res.json({
      success: true,
      message: 'If an account with that email exists, we sent a password reset link. Please check your inbox.',
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/reset-password — verifies token & updates passwordHash
router.post('/reset-password', async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const token = String(req.body?.token || '').trim();
    const password = String(req.body?.password || '');

    if (!email || !EMAIL_RE.test(email) || !token) {
      return res.status(400).json({ error: 'Invalid or missing password reset link.' });
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPasswordResetToken(user.email, user.passwordHash || 'oauth', token)) {
      return res.status(400).json({ error: 'This reset link is invalid or has expired. Please request a new one.' });
    }

    const newHash = await hashPassword(password);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        emailVerified: true,
        emailVerifyCode: null,
        emailVerifyExpiresAt: null,
      },
    });

    return res.json({
      success: true,
      message: 'Your password has been updated. You can now sign in with your new password.',
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/logout — clear the cookie with the SAME attributes it was set
// with (minus maxAge), otherwise the browser won't remove it.
router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie(SESSION_COOKIE, sessionCookieOptions());
  res.status(204).send();
});

// GET /api/auth/me — behind the guard; returns the current user for nav display.
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    res.json(safeUser(user));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
