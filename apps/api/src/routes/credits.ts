import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { requireAuth } from '../middleware/auth';
import { requireAdmin } from '../middleware/admin';
import prisma from '../prisma';

const router = Router();

export type CreditType = 'whatsapp_receipts' | 'ai_ads';

export interface CreditVoucher {
  code: string;
  type: CreditType;
  amount: number;
  priceEgp: number;
  note?: string;
  createdBy: string;
  createdAt: string;
  redeemedBy?: string;
  redeemedByEmail?: string;
  redeemedAt?: string;
}

export interface UserCreditBalance {
  whatsappReceipts: number;
  aiAds: number;
  history: Array<{
    code: string;
    type: CreditType;
    amount: number;
    redeemedAt: string;
  }>;
}

const PACK_PRESETS: Record<string, { type: CreditType; amount: number; priceEgp: number; label: string }> = {
  wa_500: { type: 'whatsapp_receipts', amount: 500, priceEgp: 150, label: '500 WhatsApp Receipts' },
  wa_1500: { type: 'whatsapp_receipts', amount: 1500, priceEgp: 350, label: '1,500 WhatsApp Receipts' },
  wa_5000: { type: 'whatsapp_receipts', amount: 5000, priceEgp: 999, label: '5,000 WhatsApp Receipts' },
  ai_100: { type: 'ai_ads', amount: 100, priceEgp: 199, label: '100 AI Ad Posts' },
  ai_300: { type: 'ai_ads', amount: 300, priceEgp: 450, label: '300 AI Ad Posts' },
};

function getCreditsDir(): string {
  const base = fs.existsSync('/data/downloads')
    ? '/data/downloads'
    : path.resolve(process.cwd(), 'uploads');
  return path.join(base, '.credits');
}

function getVouchersFile(): string {
  return path.join(getCreditsDir(), 'vouchers.json');
}

function getUserBalanceFile(userId: string): string {
  const safe = String(userId || '').replace(/[^a-z0-9_-]/gi, '');
  return path.join(getCreditsDir(), `bal_${safe}.json`);
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function generateVoucherCode(type: CreditType, amount: number): string {
  const prefix = type === 'whatsapp_receipts' ? 'QLWA' : 'QLAI';
  const rand = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${amount}-${rand()}-${rand()}`;
}

/**
 * GET /api/credits/presets
 */
router.get('/presets', (_req: Request, res: Response) => {
  res.json({ success: true, presets: PACK_PRESETS });
});

/**
 * GET /api/credits/balance
 * Authenticated user's current WhatsApp Receipt & AI Ad credit balance.
 */
router.get('/balance', requireAuth, (req: Request, res: Response) => {
  const userId = req.userId!;
  const bal = readJson<UserCreditBalance>(getUserBalanceFile(userId), {
    whatsappReceipts: 0,
    aiAds: 0,
    history: [],
  });
  res.json({ success: true, ...bal });
});

/**
 * POST /api/credits/redeem
 * Single-use voucher redemption for authenticated users.
 */
router.post('/redeem', requireAuth, async (req: Request, res: Response) => {
  const userId = req.userId!;
  const rawCode = String(req.body?.code || '').trim().toUpperCase();
  if (!rawCode) {
    return res.status(400).json({ success: false, error: 'Voucher code is required.' });
  }

  const vouchersFile = getVouchersFile();
  const vouchers = readJson<CreditVoucher[]>(vouchersFile, []);
  const idx = vouchers.findIndex((v) => v.code.toUpperCase() === rawCode);
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Invalid voucher code.' });
  }

  const voucher = vouchers[idx];
  if (voucher.redeemedAt) {
    return res.status(409).json({ success: false, error: 'This voucher code has already been redeemed.' });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  const nowIso = new Date().toISOString();
  vouchers[idx] = {
    ...voucher,
    redeemedBy: userId,
    redeemedByEmail: user?.email || userId,
    redeemedAt: nowIso,
  };
  writeJsonAtomic(vouchersFile, vouchers);

  const balFile = getUserBalanceFile(userId);
  const bal = readJson<UserCreditBalance>(balFile, {
    whatsappReceipts: 0,
    aiAds: 0,
    history: [],
  });

  if (voucher.type === 'whatsapp_receipts') {
    bal.whatsappReceipts += voucher.amount;
  } else {
    bal.aiAds += voucher.amount;
  }
  bal.history.unshift({
    code: voucher.code,
    type: voucher.type,
    amount: voucher.amount,
    redeemedAt: nowIso,
  });
  writeJsonAtomic(balFile, bal);

  return res.json({
    success: true,
    redeemed: {
      code: voucher.code,
      type: voucher.type,
      amount: voucher.amount,
    },
    balance: bal,
  });
});

/**
 * GET /api/credits/admin/list
 */
router.get('/admin/list', requireAuth, requireAdmin, (_req: Request, res: Response) => {
  const vouchers = readJson<CreditVoucher[]>(getVouchersFile(), []);
  res.json({ success: true, vouchers });
});

/**
 * POST /api/credits/admin/generate
 * Generates 1 or more single-use voucher codes for WhatsApp Receipts or AI Marketing Ad Posts.
 */
router.post('/admin/generate', requireAuth, requireAdmin, (req: Request, res: Response) => {
  const adminId = req.userId!;
  const presetKey = typeof req.body?.presetKey === 'string' ? req.body.presetKey : '';
  const preset = PACK_PRESETS[presetKey];

  let type: CreditType;
  let amount: number;
  let priceEgp: number;

  if (preset) {
    type = preset.type;
    amount = preset.amount;
    priceEgp = preset.priceEgp;
  } else {
    type = req.body?.type === 'ai_ads' ? 'ai_ads' : 'whatsapp_receipts';
    amount = Math.floor(Number(req.body?.amount || 0));
    priceEgp = Math.max(0, Number(req.body?.priceEgp || 0));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      return res.status(400).json({ success: false, error: 'Amount must be between 1 and 1,000,000.' });
    }
  }

  const quantity = Math.min(25, Math.max(1, Math.floor(Number(req.body?.quantity || 1))));
  const note = String(req.body?.note || '').trim().slice(0, 120) || undefined;

  const vouchersFile = getVouchersFile();
  const existing = readJson<CreditVoucher[]>(vouchersFile, []);
  const existingCodes = new Set(existing.map((v) => v.code));
  const created: CreditVoucher[] = [];

  for (let i = 0; i < quantity; i++) {
    let code = generateVoucherCode(type, amount);
    while (existingCodes.has(code)) {
      code = generateVoucherCode(type, amount);
    }
    existingCodes.add(code);
    created.push({
      code,
      type,
      amount,
      priceEgp,
      note,
      createdBy: adminId,
      createdAt: new Date().toISOString(),
    });
  }

  writeJsonAtomic(vouchersFile, [...created, ...existing]);
  return res.json({ success: true, created, vouchers: [...created, ...existing] });
});

/**
 * DELETE /api/credits/admin/:code
 */
router.delete('/admin/:code', requireAuth, requireAdmin, (req: Request, res: Response) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const vouchersFile = getVouchersFile();
  const existing = readJson<CreditVoucher[]>(vouchersFile, []);
  const target = existing.find((v) => v.code.toUpperCase() === code);
  if (!target) {
    return res.status(404).json({ success: false, error: 'Voucher not found.' });
  }
  if (target.redeemedAt) {
    return res.status(400).json({ success: false, error: 'Cannot delete an already redeemed voucher.' });
  }
  const next = existing.filter((v) => v.code.toUpperCase() !== code);
  writeJsonAtomic(vouchersFile, next);
  return res.json({ success: true, vouchers: next });
});

export default router;
