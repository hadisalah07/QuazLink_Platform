import prisma from '../prisma';
import { fetchProducts } from './catalog/fetchProducts';
import { generateAdCopyForProduct, type AdCopyOptions } from '../routes/ai';
import { dispatchJobToLocalRunner } from '../ws/gateway';

const runningWorkflows = new Set<string>();
let schedulerStarted = false;

function getCairoNowParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const ymd = `${get('year')}-${get('month')}-${get('day')}`;
  const hour = parseInt(get('hour'), 10) % 24;
  const minute = parseInt(get('minute'), 10);
  return { ymd, hour, minute, minutesOfDay: hour * 60 + minute };
}

function getDefaultTargetUrl(platform: string, destinations: any): string {
  if (Array.isArray(destinations) && destinations.length > 0 && destinations[0]?.url) {
    return String(destinations[0].url);
  }
  const p = platform.toLowerCase();
  if (p === 'instagram') return 'https://www.instagram.com/';
  if (p === 'tiktok') return 'https://www.tiktok.com/upload';
  if (p === 'whatsapp') return 'https://web.whatsapp.com/';
  return 'https://www.facebook.com/';
}

export async function executeWorkflow(workflowId: string, trigger: 'manual' | 'schedule' = 'manual') {
  if (runningWorkflows.has(workflowId)) {
    throw new Error('Workflow is already executing.');
  }
  runningWorkflows.add(workflowId);

  try {
    const workflow = await prisma.workflow.findUnique({ where: { id: workflowId } });
    if (!workflow) throw new Error('Workflow not found');

    const catalog = await prisma.catalog.findFirst({
      where: { id: workflow.catalogId, userId: workflow.userId },
    });
    if (!catalog) throw new Error('Linked catalog not found');

    const accounts = await prisma.socialAccount.findMany({
      where: {
        id: { in: workflow.socialAccountIds },
        userId: workflow.userId,
      },
    });
    if (accounts.length === 0) {
      throw new Error('No valid connected social accounts selected for this workflow.');
    }

    const products = await fetchProducts(catalog);
    if (!products || products.length === 0) {
      throw new Error(`Catalog "${catalog.name}" returned 0 products.`);
    }

    // Choose product
    let nextIndex = workflow.lastProductIndex;
    let selectedProduct: any;
    if (workflow.selectionMode === 'random') {
      const randIdx = Math.floor(Math.random() * products.length);
      selectedProduct = products[randIdx];
      nextIndex = (randIdx + 1) % products.length;
    } else {
      const idx = workflow.lastProductIndex % products.length;
      selectedProduct = products[idx];
      nextIndex = (idx + 1) % products.length;
    }

    // Generate AI ad copy using the exact same pipeline as /compose
    const copyOptions = (workflow.copyOptions || {}) as AdCopyOptions;
    const generated = await generateAdCopyForProduct({
      userId: workflow.userId,
      product: selectedProduct,
      presetKey: workflow.presetKey || 'fb_ig_feed',
      options: copyOptions,
    });

    // Gather media attachments
    const mediaUrls: string[] = [];
    if (Array.isArray(selectedProduct.images) && selectedProduct.images.length > 0) {
      for (const img of selectedProduct.images) {
        if (typeof img === 'string' && img.trim()) mediaUrls.push(img.trim());
      }
    } else if (typeof selectedProduct.imageUrl === 'string' && selectedProduct.imageUrl.trim()) {
      mediaUrls.push(selectedProduct.imageUrl.trim());
    }

    // Find or create workflow campaign
    const campaignName = `Workflow: ${workflow.name}`;
    let campaign = await prisma.campaign.findFirst({
      where: { userId: workflow.userId, name: campaignName },
    });
    if (!campaign) {
      campaign = await prisma.campaign.create({
        data: {
          userId: workflow.userId,
          name: campaignName,
          status: 'active',
        },
      });
    }

    // Create Post record
    const post = await prisma.post.create({
      data: {
        campaignId: campaign.id,
        content: generated.copy,
        mediaUrls,
        status: 'processing',
        scheduledAt: new Date(),
      },
    });

    // Create & immediately dispatch a Job for each selected social account
    const customDestMap = (workflow.targetDestinations || {}) as Record<string, string>;
    const createdJobs: Array<{ id: string; platform: string; targetUrl: string; dispatched: boolean }> = [];
    for (const acc of accounts) {
      const configuredUrl = typeof customDestMap[acc.id] === 'string' && customDestMap[acc.id].trim()
        ? customDestMap[acc.id].trim()
        : '';
      const targetUrl = configuredUrl || getDefaultTargetUrl(acc.platform, acc.destinations);
      const job = await prisma.job.create({
        data: {
          postId: post.id,
          socialAccountId: acc.id,
          status: 'pending',
          targetUrl,
          result: trigger === 'schedule' ? '[WORKFLOW:SCHEDULED]' : '[WORKFLOW:MANUAL]',
        },
      });

      const dispatched = await dispatchJobToLocalRunner(workflow.userId, {
        id: job.id,
        postId: post.id,
        content: generated.copy,
        mediaUrls,
        targetUrl,
        platform: acc.platform,
        socialAccountId: acc.id,
      }).catch(() => false);

      createdJobs.push({ id: job.id, platform: acc.platform, targetUrl, dispatched });
    }

    // Update workflow telemetry
    const now = new Date();
    const productSnapshot = {
      title: selectedProduct.title || 'Untitled Product',
      price: selectedProduct.price ?? null,
      currency: selectedProduct.currency || 'EGP',
      imageUrl: mediaUrls[0] || null,
      postId: post.id,
    };
    const updateData: any = {
      lastProductIndex: nextIndex,
      lastProductSnapshot: productSnapshot,
      lastRunAt: now,
      lastStatus: 'success',
      lastError: null,
      runCount: { increment: 1 },
    };
    if (trigger === 'schedule') {
      updateData.lastScheduledRunAt = now;
    }
    await prisma.workflow.update({
      where: { id: workflow.id },
      data: updateData,
    });

    console.log(
      `✅ [WorkflowEngine] "${workflow.name}" (${trigger}) fired for product "${selectedProduct.title}" -> ${createdJobs.length} job(s), source=${generated.source}`
    );

    return {
      success: true,
      workflowId: workflow.id,
      productTitle: selectedProduct.title,
      copySource: generated.source,
      postId: post.id,
      jobs: createdJobs,
    };
  } catch (err: any) {
    console.error(`❌ [WorkflowEngine] Workflow ${workflowId} failed:`, err.message);
    await prisma.workflow
      .update({
        where: { id: workflowId },
        data: {
          lastRunAt: new Date(),
          lastStatus: 'failed',
          lastError: err.message || 'Unknown error',
        },
      })
      .catch(() => {});
    throw err;
  } finally {
    runningWorkflows.delete(workflowId);
  }
}

export function startWorkflowScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  console.log('⏱️  Workflow Scheduler started (tick every 60s, timezone: Africa/Cairo)');

  setInterval(async () => {
    try {
      const activeWorkflows = await prisma.workflow.findMany({
        where: { active: true, scheduleType: { in: ['daily', 'interval'] } },
      });

      const now = new Date();
      const cairoNow = getCairoNowParts(now);

      for (const wf of activeWorkflows) {
        if (runningWorkflows.has(wf.id)) continue;

        let shouldRun = false;

        if (wf.scheduleType === 'daily') {
          const [hhStr, mmStr] = String(wf.scheduleTime || '12:00').split(':');
          const targetMinutes = (parseInt(hhStr, 10) || 0) * 60 + (parseInt(mmStr, 10) || 0);
          const diff = cairoNow.minutesOfDay - targetMinutes;
          // Fire within a 5-minute window starting at scheduleTime, ignoring manual Run Now tests!
          if (diff >= 0 && diff <= 5) {
            const lastSched = wf.lastScheduledRunAt ? getCairoNowParts(wf.lastScheduledRunAt) : null;
            const alreadyRanThisSlotToday =
              lastSched !== null &&
              lastSched.ymd === cairoNow.ymd &&
              lastSched.minutesOfDay >= targetMinutes;
            if (!alreadyRanThisSlotToday) {
              shouldRun = true;
            }
          }
        } else if (wf.scheduleType === 'interval') {
          const intervalMs = Math.max(15, wf.intervalMinutes || 60) * 60_000;
          if (!wf.lastRunAt || now.getTime() - wf.lastRunAt.getTime() >= intervalMs) {
            shouldRun = true;
          }
        }

        if (shouldRun) {
          executeWorkflow(wf.id, 'schedule').catch(() => {});
        }
      }
    } catch (err: any) {
      console.error('⚠️ [WorkflowScheduler] Tick error:', err.message);
    }
  }, 60_000);
}
