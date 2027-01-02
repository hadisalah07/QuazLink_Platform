import { Router } from 'express';
import authRouter from './auth';
import jobsRouter from './jobs';
import accountsRouter from './accounts';
import postsRouter from './posts';

import catalogsRouter from './catalogs';
import aiRouter from './ai';
import devicesRouter from './devices';
import integrationsRouter from './integrations';
import downloadsRouter from './downloads';
import adminRouter from './admin';
import posRouter from './pos';
import contactsRouter from './contacts';
import notificationsRouter from './notifications';
import telegramRouter from './telegram';
import tvRouter from './tv';
import workflowsRouter from './workflows';
import reelVideoRouter from './reel-video';
import creditsRouter from './credits';
import { requireAuth } from '../middleware/auth';
import { requireSubscription } from '../middleware/subscription';

const router = Router();

// Public auth endpoints (signup/login/logout). /me self-guards internally.
router.use('/auth', authRouter);

// Public / self-guarded download endpoints
router.use('/downloads', downloadsRouter);

// Public Contacts & Support Inquiries (Self-guarded admin routes internally)
router.use('/contacts', contactsRouter);

// Notifications System for Admins and Customers
router.use('/notifications', notificationsRouter);

// Telegram Bot Integration & Webhooks (Public webhook internally guarded)
router.use('/telegram', telegramRouter);

// POS & ERP Telemetry and Updates (Public endpoints for retail client machines)
router.use('/pos', posRouter);

// TV & Smart Home Hub (Pairing, OTA Updates, and Home Assistant Bridge)
router.use('/tv', tvRouter);

// Isolated AI Reel Video Upload Endpoint (HMAC-signed upload tokens, zero cookie/WS-blob coupling)
router.use('/reel-video', reelVideoRouter);

// Credit Voucher Generator (Admin) & User Redeem/Balance API
router.use('/credits', creditsRouter);

// Dedicated Admin Control Center (Self-guarded with requireAuth + requireAdmin)
router.use('/admin', adminRouter);

// Everything below requires a valid session or API Key (X-API-Key) AND an active paid subscription (or Admin role)
router.use('/jobs', requireAuth, requireSubscription, jobsRouter);
router.use('/accounts', requireAuth, requireSubscription, accountsRouter);
router.use('/posts', requireAuth, requireSubscription, postsRouter);
router.use('/catalogs', requireAuth, requireSubscription, catalogsRouter);
router.use('/ai', requireAuth, requireSubscription, aiRouter);
router.use('/devices', requireAuth, requireSubscription, devicesRouter);
router.use('/integrations', requireAuth, requireSubscription, integrationsRouter);
router.use('/workflows', requireAuth, requireSubscription, workflowsRouter);

export default router;
