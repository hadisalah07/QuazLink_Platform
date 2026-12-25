import { Router, Request, Response } from 'express';
import prisma from '../prisma';
import { executeWorkflow } from '../lib/workflow-engine';

const router = Router();

// GET /api/workflows
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const workflows = await prisma.workflow.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    res.json(workflows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/workflows
router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const {
      name,
      description,
      catalogId,
      socialAccountIds,
      targetDestinations,
      presetKey,
      copyOptions,
      selectionMode,
      scheduleType,
      scheduleTime,
      intervalMinutes,
      active,
    } = req.body;

    if (!name || !catalogId || !Array.isArray(socialAccountIds) || socialAccountIds.length === 0) {
      return res.status(400).json({
        error: 'Name, catalogId, and at least one socialAccountId are required.',
      });
    }

    // Verify ownership of catalog
    const catalog = await prisma.catalog.findFirst({ where: { id: catalogId, userId } });
    if (!catalog) {
      return res.status(404).json({ error: 'Catalog not found' });
    }

    // Verify ownership of accounts
    const accounts = await prisma.socialAccount.findMany({
      where: { id: { in: socialAccountIds }, userId },
      select: { id: true },
    });
    if (accounts.length === 0) {
      return res.status(400).json({ error: 'No valid social accounts found.' });
    }

    const wf = await prisma.workflow.create({
      data: {
        userId,
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        catalogId,
        socialAccountIds: accounts.map((a) => a.id),
        targetDestinations:
          targetDestinations && typeof targetDestinations === 'object' ? targetDestinations : {},
        presetKey: presetKey || 'fb_ig_feed',
        copyOptions: copyOptions || {},
        selectionMode: selectionMode === 'random' ? 'random' : 'rotate',
        scheduleType: ['daily', 'interval', 'manual'].includes(scheduleType) ? scheduleType : 'daily',
        scheduleTime: /^\d{2}:\d{2}$/.test(String(scheduleTime || '')) ? String(scheduleTime) : '12:00',
        intervalMinutes: Math.max(15, parseInt(String(intervalMinutes || 1440), 10) || 1440),
        active: active !== false,
      },
    });

    res.status(201).json(wf);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/workflows/:id
router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const existing = await prisma.workflow.findFirst({
      where: { id: req.params.id, userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Workflow not found' });
    }

    const data: any = {};
    if (req.body.name !== undefined) data.name = String(req.body.name).trim();
    if (req.body.description !== undefined) data.description = req.body.description ? String(req.body.description).trim() : null;
    if (req.body.catalogId !== undefined) {
      const cat = await prisma.catalog.findFirst({ where: { id: req.body.catalogId, userId } });
      if (!cat) return res.status(404).json({ error: 'Catalog not found' });
      data.catalogId = cat.id;
    }
    if (Array.isArray(req.body.socialAccountIds)) {
      const accs = await prisma.socialAccount.findMany({
        where: { id: { in: req.body.socialAccountIds }, userId },
        select: { id: true },
      });
      if (accs.length === 0) return res.status(400).json({ error: 'At least one valid account is required.' });
      data.socialAccountIds = accs.map((a) => a.id);
    }
    if (req.body.presetKey !== undefined) data.presetKey = String(req.body.presetKey);
    if (req.body.targetDestinations !== undefined && typeof req.body.targetDestinations === 'object') {
      data.targetDestinations = req.body.targetDestinations;
    }
    if (req.body.copyOptions !== undefined) data.copyOptions = req.body.copyOptions;
    if (req.body.selectionMode !== undefined) data.selectionMode = req.body.selectionMode === 'random' ? 'random' : 'rotate';
    if (req.body.scheduleType !== undefined && ['daily', 'interval', 'manual'].includes(req.body.scheduleType)) {
      data.scheduleType = req.body.scheduleType;
    }
    if (req.body.scheduleTime !== undefined && /^\d{2}:\d{2}$/.test(String(req.body.scheduleTime))) {
      data.scheduleTime = String(req.body.scheduleTime);
    }
    if (req.body.intervalMinutes !== undefined) {
      data.intervalMinutes = Math.max(15, parseInt(String(req.body.intervalMinutes), 10) || 1440);
    }
    if (req.body.active !== undefined) data.active = Boolean(req.body.active);

    const updated = await prisma.workflow.update({
      where: { id: existing.id },
      data,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/workflows/:id
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const existing = await prisma.workflow.findFirst({
      where: { id: req.params.id, userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    await prisma.workflow.delete({ where: { id: existing.id } });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/workflows/:id/run
router.post('/:id/run', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const existing = await prisma.workflow.findFirst({
      where: { id: req.params.id, userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    const result = await executeWorkflow(existing.id, 'manual');
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
