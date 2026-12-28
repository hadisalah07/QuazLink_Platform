import { Request, Response, NextFunction } from 'express';
import prisma from '../prisma';
import { hasActiveSubscription } from '../routes/auth';

/**
 * Subscription guard: requires the authenticated user to hold an active paid
 * subscription (starter, business_pro, enterprise_cloud) or admin role.
 * Must be placed after `requireAuth`.
 */
export async function requireSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        role: true,
        subscriptionPlan: true,
        subscriptionExpiresAt: true,
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!hasActiveSubscription(user)) {
      return res.status(403).json({
        error: 'Active subscription required. Please upgrade your plan to use QuazLink Automation services.',
        code: 'SUBSCRIPTION_REQUIRED',
      });
    }

    next();
  } catch (err: any) {
    console.error('[requireSubscription] error:', err?.message || err);
    return res.status(500).json({ error: 'Failed to verify subscription status' });
  }
}
