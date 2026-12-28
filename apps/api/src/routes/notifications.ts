import { Router, Request, Response } from 'express';
import prisma from '../prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();

async function resolveCurrentUser(req: Request) {
  const userId = req.userId;
  if (!userId) return null;
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true },
  });
}

/**
 * GET /api/notifications
 * Retrieve notifications for current user / admin
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const isSuperAdmin = user.email?.toLowerCase() === 'hadisalah07@gmail.com';
    const isAdmin = isSuperAdmin || user.role === 'admin';

    const where: any = isAdmin
      ? {
          OR: [
            { userId: user.id },
            { role: 'admin' },
          ],
        }
      : {
          userId: user.id,
        };

    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.notification.count({
        where: {
          ...where,
          isRead: false,
        },
      }),
    ]);

    return res.json({ items, unreadCount });
  } catch (error: any) {
    console.error('[Notifications API] Error fetching notifications:', error);
    return res.status(500).json({ error: 'Failed to retrieve notifications.' });
  }
});

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read
 */
router.patch('/:id/read', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const { id } = req.params;
    const isSuperAdmin = user.email?.toLowerCase() === 'hadisalah07@gmail.com';
    const isAdmin = isSuperAdmin || user.role === 'admin';

    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    if (!isAdmin && existing.userId !== user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
    return res.json({ success: true, item: updated });
  } catch (error: any) {
    console.error('[Notifications API] Error marking notification read:', error);
    return res.status(500).json({ error: 'Failed to mark notification as read.' });
  }
});

/**
 * POST /api/notifications/mark-all-read
 * Mark all notifications for current user/role as read
 */
router.post('/mark-all-read', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const isSuperAdmin = user.email?.toLowerCase() === 'hadisalah07@gmail.com';
    const isAdmin = isSuperAdmin || user.role === 'admin';

    const where: any = isAdmin
      ? {
          OR: [
            { userId: user.id },
            { role: 'admin' },
          ],
        }
      : {
          userId: user.id,
        };

    await prisma.notification.updateMany({
      where: {
        ...where,
        isRead: false,
      },
      data: {
        isRead: true,
      },
    });

    return res.json({ success: true });
  } catch (error: any) {
    console.error('[Notifications API] Error marking all notifications read:', error);
    return res.status(500).json({ error: 'Failed to mark notifications as read.' });
  }
});

export default router;

