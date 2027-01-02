import { Router, Request, Response } from 'express';
import prisma from '../prisma';
import {
  executeWorkflow,
  getNextRandomDailySchedule,
  getWorkflowLiveStatus,
  isWorkflowRunning,
  pickNextUnpublishedProduct,
  syncWorkflowNewArrivals,
} from '../lib/workflow-engine';
import { fetchProducts } from '../lib/catalog/fetchProducts';
import { liveHub } from '../ws/liveHub';

const router = Router();

// GET /api/workflows
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const workflows = await prisma.workflow.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    // Fetch products once per unique catalogId so cards can show Next Product & fallback Last Product
    const forceFreshCatalog = req.query.fresh === '1';
    const uniqueCatalogIds = Array.from(new Set(workflows.map((w) => w.catalogId)));
    const catalogProductsMap = new Map<string, any[]>();
    if (uniqueCatalogIds.length > 0) {
      const catalogs = await prisma.catalog.findMany({
        where: { id: { in: uniqueCatalogIds }, userId },
      });
      await Promise.all(
        catalogs.map(async (cat) => {
          try {
            const prods = await Promise.race<any[]>([
              fetchProducts(cat, { maxCacheAgeMs: forceFreshCatalog ? 0 : 45_000 }),
              new Promise<any[]>((_, rej) => setTimeout(() => rej(new Error('Catalog timeout')), 8500)),
            ]);
            catalogProductsMap.set(cat.id, Array.isArray(prods) ? prods : []);
          } catch {
            catalogProductsMap.set(cat.id, []);
          }
        })
      );
    }

    const enriched = await Promise.all(
      workflows.map(async (wf) => {
        const products = catalogProductsMap.get(wf.catalogId) || [];
        let lastSnapshot = wf.lastProductSnapshot as any;

        // Backfill preview for workflows that ran before lastProductSnapshot column existed
        if (!lastSnapshot && wf.lastRunAt) {
          try {
            const camp = await prisma.campaign.findFirst({
              where: { userId, name: `Workflow: ${wf.name}` },
              select: { id: true },
            });
            if (camp) {
              const lastPost = await prisma.post.findFirst({
                where: { campaignId: camp.id },
                orderBy: { createdAt: 'desc' },
                select: { id: true, content: true, mediaUrls: true },
              });
              if (lastPost) {
                const firstImg = Array.isArray(lastPost.mediaUrls) ? lastPost.mediaUrls[0] || null : null;
                let fallbackTitle = 'Published Post';
                if (wf.selectionMode !== 'random' && products.length > 0) {
                  const prevIdx = (wf.lastProductIndex - 1 + products.length) % products.length;
                  fallbackTitle = products[prevIdx]?.title || fallbackTitle;
                } else if (lastPost.content) {
                  fallbackTitle = lastPost.content.split('\n')[0].replace(/[*_]/g, '').trim().slice(0, 60);
                }
                const matchedProd = products.find((p) => p.title === fallbackTitle);
                lastSnapshot = {
                  title: fallbackTitle,
                  price: matchedProd?.price ?? null,
                  currency: matchedProd?.currency || 'EGP',
                  imageUrl: firstImg || matchedProd?.imageUrl || (matchedProd?.images?.[0] ?? null),
                  postId: lastPost.id,
                  excerpt: lastPost.content ? lastPost.content.slice(0, 90) : null,
                };
              }
            }
          } catch {}
        }

        let nextProduct: any = null;
        let publishedCount = 0;
        let newArrivalsCount = 0;
        let totalCatalogProducts = products.length;
        const activeCycle = wf.currentCycle || 1;
        if (products.length > 0) {
          try {
            const syncedArrivals = await syncWorkflowNewArrivals(wf, products);
            const picked = await pickNextUnpublishedProduct(
              { ...wf, priorityQueueKeys: syncedArrivals.priorityQueueKeys },
              products
            );
            publishedCount = picked.publishedCountInCycle;
            newArrivalsCount = picked.newArrivalsQueued;
            if (wf.selectionMode === 'random' && !picked.isNewArrival) {
              nextProduct = {
                mode: 'random',
                totalProducts: products.length,
                remainingInCycle: picked.remainingInCycle,
                isNewArrival: false,
                newArrivalsQueued: 0,
              };
            } else if (picked.selectedProduct) {
              const np = picked.selectedProduct;
              const img =
                (Array.isArray(np.images) && np.images[0]) ||
                np.imageUrl ||
                null;
              nextProduct = {
                mode: wf.selectionMode === 'random' ? 'random' : 'rotate',
                index: picked.selectedIndex + 1,
                totalProducts: products.length,
                remainingInCycle: picked.remainingInCycle,
                isNewArrival: picked.isNewArrival,
                newArrivalsQueued: picked.newArrivalsQueued,
                title: np.title || 'Product',
                price: np.price ?? null,
                currency: np.currency || 'EGP',
                imageUrl: img,
              };
            }
          } catch {}
        }

        const { knownProductKeys: _omitKnown, ...safeWf } = wf as any;
        const resolvedSchedule =
          wf.scheduleType === 'random_daily'
            ? getNextRandomDailySchedule(wf)
            : null;
        return {
          ...safeWf,
          isRunning: isWorkflowRunning(wf.id),
          liveStatus: getWorkflowLiveStatus(wf.id),
          resolvedSchedule,
          lastProductSnapshot: lastSnapshot || null,
          nextProduct,
          publishedCountInCycle: publishedCount,
          newArrivalsCount,
          totalCatalogProducts,
          currentCycle: activeCycle,
        };
      })
    );

    res.json(enriched);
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
        scheduleType: ['daily', 'random_daily', 'interval', 'manual'].includes(scheduleType)
          ? scheduleType
          : 'daily',
        scheduleTime:
          scheduleType === 'random_daily'
            ? /^\d{2}:\d{2}-\d{2}:\d{2}$/.test(String(scheduleTime || ''))
              ? String(scheduleTime)
              : '10:00-22:00'
            : /^\d{2}:\d{2}$/.test(String(scheduleTime || ''))
              ? String(scheduleTime)
              : '12:00',
        intervalMinutes: Math.max(15, parseInt(String(intervalMinutes || 1440), 10) || 1440),
        active: active !== false,
      },
    });

    liveHub.broadcastWorkflowUpdate(userId, {
      workflowId: wf.id,
      workflowName: wf.name,
      event: 'created',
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
    if (
      req.body.scheduleType !== undefined &&
      ['daily', 'random_daily', 'interval', 'manual'].includes(req.body.scheduleType)
    ) {
      data.scheduleType = req.body.scheduleType;
    }
    const effectiveScheduleType = data.scheduleType || existing.scheduleType;
    if (req.body.scheduleTime !== undefined) {
      const rawTime = String(req.body.scheduleTime);
      if (effectiveScheduleType === 'random_daily') {
        if (/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(rawTime)) {
          data.scheduleTime = rawTime;
        }
      } else if (/^\d{2}:\d{2}$/.test(rawTime)) {
        data.scheduleTime = rawTime;
      }
    } else if (data.scheduleType === 'random_daily' && !/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(existing.scheduleTime || '')) {
      data.scheduleTime = '10:00-22:00';
    } else if (data.scheduleType === 'daily' && !/^\d{2}:\d{2}$/.test(existing.scheduleTime || '')) {
      data.scheduleTime = '12:00';
    }
    if (req.body.intervalMinutes !== undefined) {
      data.intervalMinutes = Math.max(15, parseInt(String(req.body.intervalMinutes), 10) || 1440);
    }
    if (req.body.active !== undefined) data.active = Boolean(req.body.active);

    const updated = await prisma.workflow.update({
      where: { id: existing.id },
      data,
    });

    liveHub.broadcastWorkflowUpdate(userId, {
      workflowId: updated.id,
      workflowName: updated.name,
      event: 'updated',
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
    liveHub.broadcastWorkflowUpdate(userId, {
      workflowId: existing.id,
      workflowName: existing.name,
      event: 'deleted',
    });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/workflows/:id/reset-history - Start a fresh product publishing cycle
router.post('/:id/reset-history', async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const existing = await prisma.workflow.findFirst({
      where: { id: req.params.id, userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    const updated = await prisma.workflow.update({
      where: { id: existing.id },
      data: {
        currentCycle: (existing.currentCycle || 1) + 1,
        lastProductIndex: 0,
        priorityQueueKeys: [],
      },
    });
    liveHub.broadcastWorkflowUpdate(userId, {
      workflowId: existing.id,
      workflowName: existing.name,
      event: 'reset',
    });
    res.json({ success: true, currentCycle: updated.currentCycle });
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
    // Fire asynchronously so 50s Gemini + ~35s Runner Reel render never hit Cloudflare's 100s 524 timeout.
    // The UI tracks every step live via GET /api/workflows (liveStatus + logs + auto-poll).
    void executeWorkflow(existing.id, 'manual').catch((err: any) => {
      console.error(`[Workflows] Manual run failed for ${existing.id}:`, err?.message || err);
    });
    res.status(202).json({
      success: true,
      started: true,
      workflowId: existing.id,
      message: 'Workflow execution started in background.',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
