import { Router, Request, Response } from 'express';
import prisma from '../prisma';
import { requireAuth } from '../middleware/auth';
import { requireAdmin } from '../middleware/admin';
import { extractClientIp, resolveGeoLocation, getCountryFlag } from '../lib/geoip';
import { buildContactAdminIntel, buildContactAdminIntelBatch } from '../lib/contactIntel';
import { verifyToken, SESSION_COOKIE } from '../lib/auth';
import { liveHub } from '../ws/liveHub';
import { telegramService } from '../services/telegramService';
import { sendSupportReplyEmail } from '../services/emailService';

const router = Router();

// In-memory rate limiting map for contact form submissions: IP -> timestamp[]
const submitRateLimit = new Map<string, number[]>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000; // 15 minutes
  const maxSubmissions = 5; // max 5 messages per 15 min per IP

  const timestamps = (submitRateLimit.get(ip) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxSubmissions) {
    return false;
  }
  timestamps.push(now);
  submitRateLimit.set(ip, timestamps);
  return true;
}

/**
 * POST /api/contacts
 * Public contact / support inquiry submission
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const rawIp = extractClientIp(req);

    if (!checkRateLimit(rawIp)) {
      return res.status(429).json({
        error: 'Too many messages sent. Please wait a few minutes before submitting again.',
      });
    }

    const { name, email, phone, category, subject, message, userId } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Name is required (minimum 2 characters).' });
    }

    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }

    if (!subject || typeof subject !== 'string' || subject.trim().length < 3) {
      return res.status(400).json({ error: 'Subject is required (minimum 3 characters).' });
    }

    if (!message || typeof message !== 'string' || message.trim().length < 10) {
      return res.status(400).json({ error: 'Message content is required (minimum 10 characters).' });
    }

    const validCategories = [
      'subscription_renewal',
      'sales_inquiry',
      'pos_support',
      'runner_support',
      'general',
    ];
    const cleanCategory = validCategories.includes(category) ? category : 'general';
    const cleanPhone = phone && typeof phone === 'string' ? phone.trim().slice(0, 30) : null;
    const normalizedEmail = email.trim().toLowerCase().slice(0, 150);

    // Resolve User ID if logged in or registered with this email
    let resolvedUserId: string | null = (typeof userId === 'string' && userId.trim()) ? userId.trim() : null;
    if (!resolvedUserId) {
      const cookieToken = req.cookies?.[SESSION_COOKIE];
      if (cookieToken) {
        const payload = verifyToken(cookieToken);
        if (payload?.userId) {
          resolvedUserId = payload.userId;
        }
      }
    }

    if (!resolvedUserId) {
      // Check if user exists by email in DB
      const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true, phone: true },
      });
      if (existingUser) {
        resolvedUserId = existingUser.id;
        if (cleanPhone && !existingUser.phone) {
          await prisma.user.update({
            where: { id: existingUser.id },
            data: { phone: cleanPhone },
          }).catch(() => {});
        }
      }
    } else if (cleanPhone) {
      // If user was resolved, optionally sync their phone if unset
      await prisma.user.updateMany({
        where: { id: resolvedUserId, phone: null },
        data: { phone: cleanPhone },
      }).catch(() => {});
    }

    // Resolve Geo location
    const geo = await resolveGeoLocation(rawIp, req.headers as Record<string, string | string[] | undefined>);

    const created = await prisma.contactMessage.create({
      data: {
        userId: resolvedUserId,
        name: name.trim().slice(0, 100),
        email: normalizedEmail,
        phone: cleanPhone,
        category: cleanCategory,
        subject: subject.trim().slice(0, 200),
        message: message.trim().slice(0, 5000),
        status: 'pending',
        ipAddress: rawIp.slice(0, 50),
        country: geo.country,
        city: geo.city,
        countryCode: geo.countryCode,
      },
    });

    // 1. Notify Admins in real-time
    const adminNotif = await prisma.notification.create({
      data: {
        role: 'admin',
        type: 'contact_new',
        title: `استفسار جديد من ${name.trim()}`,
        message: `${cleanCategory === 'subscription_renewal' ? 'تجديد اشتراك' : subject.trim()}: ${message.trim().slice(0, 120)}...`,
        link: '/admin/contacts',
      },
    }).catch(() => null);

    // 2. If registered customer, notify them of successful receipt
    let customerNotif: any = null;
    if (resolvedUserId) {
      customerNotif = await prisma.notification.create({
        data: {
          userId: resolvedUserId,
          type: 'contact_received',
          title: 'تم استلام استفسارك بنجاح',
          message: `تم تسجيل تذكرتك برقم #${created.id.slice(0, 8)} (${subject.trim()}). سيتواصل معك فريق الإدارة قريباً.`,
          link: '/contact',
        },
      }).catch(() => null);
    }

    // 3. Compute Admin-Only Identity & Real-IP Intel (non-fatal)
    const adminIntel = await buildContactAdminIntel(created).catch(() => null);
    const adminPayload = {
      ...created,
      flag: geo.flag,
      adminIntel,
    };

    // 4. Broadcast real-time WebSocket events (adminPayload sent ONLY to admins)
    liveHub.broadcastNewContact(adminPayload);
    if (adminNotif) {
      liveHub.broadcastNotification({ role: 'admin' }, adminNotif);
    }
    if (customerNotif && resolvedUserId) {
      liveHub.broadcastNotification({ userId: resolvedUserId }, customerNotif);
    }

    // 5. Forward to Admin on Telegram Bot immediately (non-blocking)
    telegramService.notifyNewContact(adminPayload).catch((err) => {
      console.warn('[Contacts API] Telegram forward notice:', err.message);
    });

    return res.status(201).json({
      success: true,
      messageId: created.id,
      userId: resolvedUserId,
      createdAt: created.createdAt,
    });
  } catch (error: any) {
    console.error('[Contacts API] Error creating contact message:', error);
    return res.status(500).json({ error: 'Failed to submit your message. Please try again later.' });
  }
});

/**
 * GET /api/contacts/my
 * Logged-in user fetches their submitted inquiries & admin replies
 */
router.get('/my', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    const userEmail = user?.email?.toLowerCase();

    const items = await prisma.contactMessage.findMany({
      where: {
        OR: [
          { userId },
          ...(userEmail ? [{ email: userEmail }] : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    // Auto-mark any unread replies as read & acknowledged
    const unreadReplies = items.filter((item) => item.adminReply && item.replyStatus !== 'read');
    if (unreadReplies.length > 0) {
      const now = new Date();
      const idsToMark = unreadReplies.map((it) => it.id);
      await prisma.contactMessage.updateMany({
        where: { id: { in: idsToMark } },
        data: {
          replyStatus: 'read',
          replyReadAt: now,
        },
      }).catch(() => {});

      // Notify admins live that the customer has read the reply
      for (const it of unreadReplies) {
        liveHub.broadcastToAdmins({
          type: 'contact:reply_status',
          contactId: it.id,
          replyStatus: 'read',
          replyDeliveredAt: it.replyDeliveredAt || now,
          replyReadAt: now,
        });
      }
    }

    return res.json({ items });
  } catch (error: any) {
    console.error('[Contacts API] Error fetching user inquiries:', error);
    return res.status(500).json({ error: 'Failed to retrieve your inquiries.' });
  }
});

/**
 * POST /api/contacts/:id/ack
 * Public/User client ACK for delivery or read of an admin reply
 */
router.post('/:id/ack', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status = 'delivered' } = req.body;

    if (status !== 'delivered' && status !== 'read') {
      return res.status(400).json({ error: 'Invalid ACK status (must be delivered or read).' });
    }

    await liveHub.handleReplyAck(id, status);
    return res.json({ success: true, contactId: id, status });
  } catch (error: any) {
    console.error('[Contacts API] Error handling reply ACK:', error);
    return res.status(500).json({ error: 'Failed to acknowledge reply.' });
  }
});

/**
 * GET /api/contacts/admin/list
 * Admin list endpoint with filtering & pagination
 */
router.get('/admin/list', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { status, category, search, page = '1', limit = '20' } = req.query;

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const take = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 20));
    const skip = (pageNum - 1) * take;

    const where: any = {};

    if (status && typeof status === 'string' && status !== 'all') {
      where.status = status;
    }

    if (category && typeof category === 'string' && category !== 'all') {
      where.category = category;
    }

    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { subject: { contains: q, mode: 'insensitive' } },
        { message: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [items, total, pendingCount, inProgressCount, resolvedCount] = await Promise.all([
      prisma.contactMessage.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.contactMessage.count({ where }),
      prisma.contactMessage.count({ where: { status: 'pending' } }),
      prisma.contactMessage.count({ where: { status: 'in_progress' } }),
      prisma.contactMessage.count({ where: { status: 'resolved' } }),
    ]);

    const intelMap = await buildContactAdminIntelBatch(items).catch(() => new Map());

    const formatted = items.map((item) => ({
      ...item,
      flag: getCountryFlag(item.countryCode),
      adminIntel: intelMap.get(item.id) || null,
    }));

    return res.json({
      items: formatted,
      pagination: {
        page: pageNum,
        limit: take,
        total,
        totalPages: Math.ceil(total / take) || 1,
      },
      counts: {
        pending: pendingCount,
        inProgress: inProgressCount,
        resolved: resolvedCount,
        all: pendingCount + inProgressCount + resolvedCount,
      },
    });
  } catch (error: any) {
    console.error('[Contacts API] Error listing admin messages:', error);
    return res.status(500).json({ error: 'Failed to retrieve inquiries.' });
  }
});

/**
 * POST /api/contacts/admin/:id/reply
 * Admin in-platform reply to inquiry (registered users only)
 */
router.post('/admin/:id/reply', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { reply } = req.body;

    if (!reply || typeof reply !== 'string' || reply.trim().length < 2) {
      return res.status(400).json({ error: 'Reply text is required (minimum 2 characters).' });
    }

    const message = await prisma.contactMessage.findUnique({
      where: { id },
      include: { user: true },
    });

    if (!message) {
      return res.status(404).json({ error: 'Inquiry not found.' });
    }

    // Verify whether the sender is a registered user
    let targetUserId = message.userId;
    if (!targetUserId) {
      const user = await prisma.user.findUnique({ where: { email: message.email.toLowerCase() } });
      if (!user) {
        return res.status(400).json({
          error: 'الرد عبر المنصة متاح فقط للأعضاء المسجلين. هذا الزائر غير مسجل في المنصة حتى الآن، يمكنك التواصل معه عبر البريد أو الهاتف.',
        });
      }
      targetUserId = user.id;
    }

    const adminUser = (req as any).currentUser || (req as any).user;
    let adminIdentifier = adminUser?.name || adminUser?.email;
    if (!adminIdentifier && req.userId) {
      const u = await prisma.user.findUnique({ where: { id: req.userId }, select: { name: true, email: true } });
      adminIdentifier = u?.name || u?.email;
    }
    adminIdentifier = adminIdentifier || 'QuazLink Management';

    const updated = await prisma.contactMessage.update({
      where: { id },
      data: {
        userId: targetUserId,
        adminReply: reply.trim(),
        repliedAt: new Date(),
        repliedBy: adminIdentifier,
        replyStatus: 'sent',
        status: 'contacted',
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            createdAt: true,
          },
        },
      },
    });

    // Notify customer in real-time on platform
    let customerNotif: any = null;
    if (targetUserId) {
      customerNotif = await prisma.notification.create({
        data: {
          userId: targetUserId,
          type: 'contact_reply',
          title: 'رد رسمي جديد من إدارة QuazLink',
          message: `قامت الإدارة بالرد على استفسارك (${message.subject}): "${reply.trim().slice(0, 110)}..."`,
          link: '/contact',
        },
      }).catch(() => null);
    }

    // Real-time WebSocket broadcast to Customer active tab and Admin dashboard
    liveHub.broadcastReply(id, targetUserId, updated);
    if (customerNotif && targetUserId) {
      liveHub.broadcastNotification({ userId: targetUserId }, customerNotif);
    }

    // Send official email reply from support@quazlink.site (non-blocking)
    if (updated.email) {
      sendSupportReplyEmail({
        to: updated.email,
        customerName: updated.name,
        ticketId: updated.id,
        subject: updated.subject,
        replyText: reply.trim(),
        originalMessage: updated.message,
        repliedBy: adminIdentifier,
      }).catch((err) => {
        console.warn('[Contacts API] Email reply notice:', err?.message || err);
      });
    }

    return res.json({ success: true, item: updated });
  } catch (error: any) {
    console.error('[Contacts API] Error replying to message:', error);
    return res.status(500).json({ error: 'Failed to send reply.' });
  }
});

/**
 * PATCH /api/contacts/admin/:id
 * Admin update status & notes
 */
router.patch('/admin/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, adminNotes } = req.body;

    const data: any = {};
    if (status && typeof status === 'string') {
      const allowed = ['pending', 'in_progress', 'contacted', 'resolved', 'spam'];
      if (allowed.includes(status)) {
        data.status = status;
      }
    }
    if (typeof adminNotes === 'string') {
      data.adminNotes = adminNotes;
    }

    const updated = await prisma.contactMessage.update({
      where: { id },
      data,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            createdAt: true,
          },
        },
      },
    });

    return res.json({ success: true, item: updated });
  } catch (error: any) {
    console.error('[Contacts API] Error updating contact message:', error);
    return res.status(500).json({ error: 'Failed to update message.' });
  }
});

/**
 * DELETE /api/contacts/admin/:id
 * Admin delete message
 */
router.delete('/admin/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.contactMessage.delete({ where: { id } });
    return res.json({ success: true, deletedId: id });
  } catch (error: any) {
    console.error('[Contacts API] Error deleting contact message:', error);
    return res.status(500).json({ error: 'Failed to delete message.' });
  }
});

export default router;
