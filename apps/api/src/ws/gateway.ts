import { WebSocketServer, WebSocket } from 'ws';
import { Server as HttpServer } from 'http';
import { verify } from 'jsonwebtoken';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import crypto from 'crypto';
import prisma from '../prisma';
import { addWhatsappless, extractPhone } from '../services/whatsappless';
import { resolveGeoLocation } from '../lib/geoip';
import { liveHub } from './liveHub';
import { telegramService } from '../services/telegramService';
import { hasActiveSubscription } from '../routes/auth';
import { createRenderUploadUrl } from '../routes/reel-video';

// Lightweight in-memory execution log buffer per job (used for Telegram Workflow Run Logs)
const jobExecutionLogs = new Map<string, { startedAt: number; lines: string[] }>();

function recordJobLog(jobId: string, message: string) {
  if (!jobId || !message) return;
  let entry = jobExecutionLogs.get(jobId);
  if (!entry) {
    entry = { startedAt: Date.now(), lines: [] };
    jobExecutionLogs.set(jobId, entry);
  }
  const timeStr = new Date().toLocaleTimeString('en-GB', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  entry.lines.push(`[${timeStr}] ${String(message).trim()}`);
  if (entry.lines.length > 20) {
    entry.lines = entry.lines.slice(-20);
  }
  // Prune stale entries older than 30 min to keep memory bounded
  if (jobExecutionLogs.size > 200) {
    const cutoff = Date.now() - 30 * 60_000;
    for (const [k, v] of jobExecutionLogs.entries()) {
      if (v.startedAt < cutoff) jobExecutionLogs.delete(k);
    }
  }
}

async function notifyIfWorkflowJob(
  jobId: string,
  status: 'success' | 'failed',
  details: {
    resultMessage?: string | null;
    errorMessage?: string | null;
    screenshotUrl?: string | null;
  }
) {
  try {
    const logEntry = jobExecutionLogs.get(jobId);
    jobExecutionLogs.delete(jobId);

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        socialAccount: { select: { platform: true } },
        post: {
          select: {
            content: true,
            campaign: { select: { name: true, userId: true } },
          },
        },
      },
    });

    const campaignName = job?.post?.campaign?.name || '';
    if (!campaignName.startsWith('Workflow: ')) {
      return; // Not a workflow job (manual compose or WhatsApp invoice)
    }

    const workflowName = campaignName.replace(/^Workflow:\s*/, '').trim();
    const userId = job?.post?.campaign?.userId;
    const wf = userId
      ? await prisma.workflow
          .findFirst({
            where: { userId, name: workflowName },
            select: {
              runCount: true,
              currentCycle: true,
              lastProductSnapshot: true,
            },
          })
          .catch(() => null)
      : null;

    const snap = (wf?.lastProductSnapshot || null) as any;
    const productTitle = snap?.title ? String(snap.title) : undefined;
    const productPrice =
      snap?.price !== undefined && snap?.price !== null
        ? `${snap.price} ${snap.currency || 'EGP'}`
        : null;

    const startMs = logEntry?.startedAt || (job?.createdAt ? new Date(job.createdAt).getTime() : null);
    const durationSec = startMs ? Math.max(1, Math.round((Date.now() - startMs) / 1000)) : null;

    const logs = [...(logEntry?.lines || [])];
    if (status === 'success' && details.resultMessage) {
      logs.push(`✅ ${details.resultMessage}`);
    } else if (status === 'failed' && details.errorMessage) {
      logs.push(`❌ ${details.errorMessage}`);
    }

    await telegramService.notifyWorkflowRunResult({
      status,
      workflowName,
      platform: job?.socialAccount?.platform || undefined,
      productTitle,
      productPrice,
      runCount: wf?.runCount,
      currentCycle: wf?.currentCycle,
      durationSec,
      jobId,
      captionPreview: job?.post?.content || null,
      resultMessage: details.resultMessage || null,
      errorMessage: details.errorMessage || null,
      logs,
      screenshotUrl: details.screenshotUrl || null,
    });
  } catch (err: any) {
    console.warn(`[Gateway] Failed to send Telegram workflow log for job ${jobId}:`, err.message);
  }
}

interface AuthenticatedSocket extends WebSocket {
  deviceId?: string;
  userId?: string;
  isAlive?: boolean;
  platform?: string;
  capabilities?: Set<string>;
}

interface PendingRenderEntry {
  deviceId: string;
  onProgress?: (message: string, percent?: number) => void;
  resolve: (result: {
    rendered: boolean;
    videoUrl?: string;
    filename?: string;
    sizeBytes?: number;
    code?: string;
    error?: string;
  }) => void;
  timer: NodeJS.Timeout;
}

// Isolated in-memory map for pending local render:dispatch calls (never touches prisma.job)
const pendingRenders = new Map<string, PendingRenderEntry>();
const RENDER_DISPATCH_TIMEOUT_MS = 5 * 60 * 1000;

// In-memory active device sockets map: userId -> Map<deviceId, AuthenticatedSocket>
const activeDevices = new Map<string, Map<string, AuthenticatedSocket>>();

// Dynamic OTA Selectors Bundle (Updated on cloud, pulled by runners)
const CURRENT_OTA_SELECTORS = {
  version: '2026.08.14-v1',
  timestamp: Date.now(),
  platforms: {
    facebook: {
      composerDialog: '[role="dialog"]',
      postButton: 'div[aria-label="Post"], div[aria-label="نشر"], button:has-text("Post")',
      photoUploadInput: 'input[type="file"][accept*="image"]',
      textArea: '[contenteditable="true"][role="textbox"]',
    },
    instagram: {
      newPostButton: 'svg[aria-label="New post"], svg[aria-label="منشور جديد"]',
      fileInput: 'input[type="file"]',
      captionArea: 'div[aria-label="Write a caption..."], div[aria-label="أكتب شرحاً توضيحياً..."]',
      shareButton: 'div[role="button"]:has-text("Share"), div[role="button"]:has-text("مشاركة")',
    },
    tiktok: {
      uploadButton: 'a[href*="/upload"]',
      captionInput: '.notranslate.public-DraftEditor-content',
      postButton: 'button:has-text("Post"), button:has-text("نشر")',
    },
  },
};

export function setupWebSocketGateway(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });
  const wssLive = liveHub.getWebSocketServer();

  server.on('upgrade', (request, socket, head) => {
    try {
      const pathname = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`).pathname;

      if (pathname === '/ws/runner') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else if (pathname === '/ws/live' || pathname === '/ws/chat' || pathname === '/ws/contacts') {
        wssLive.handleUpgrade(request, socket, head, (ws) => {
          wssLive.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  console.log('🛡️ WebSocket Gateway initialized on /ws/runner (Runners) & /ws/live (Live Hub)');

  // Periodic background watchdog to reconcile any stuck/dispatched jobs (runs every 15s)
  setInterval(async () => {
    try {
      // 1. Hard Timeout Guard: Any job stuck in 'dispatched' for > 6 minutes is timed out
      const hardTimeoutThreshold = new Date(Date.now() - 360_000);
      const timeoutMsg =
        'Automation timed out (> 6 min on runner without completion). Please check runner logs or reconnect WhatsApp session.';
      const hungJobs = await prisma.job.findMany({
        where: {
          status: 'dispatched',
          updatedAt: { lt: hardTimeoutThreshold },
        },
        select: { id: true },
      });
      if (hungJobs.length > 0) {
        const hungIds = hungJobs.map((j) => j.id);
        await prisma.job.updateMany({
          where: { id: { in: hungIds }, status: 'dispatched' },
          data: {
            status: 'failed',
            completedAt: new Date(),
            result: timeoutMsg,
          },
        });
        console.warn(`⚠️ Watchdog force-failed ${hungIds.length} hung dispatched job(s) older than 6 minutes.`);
        for (const hungId of hungIds) {
          void notifyIfWorkflowJob(hungId, 'failed', { errorMessage: timeoutMsg });
        }
      }

      // 2. Reconcile pending jobs across active connected devices
      for (const [userId, devices] of activeDevices.entries()) {
        for (const [deviceId, socket] of devices.entries()) {
          if (socket.readyState === WebSocket.OPEN) {
            await reconcilePendingJobs(userId, deviceId);
          }
        }
      }
    } catch (e: any) {
      console.error('Watchdog error:', e.message);
    }
  }, 15000);

  wss.on('connection', async (ws: AuthenticatedSocket, req) => {
    try {
      const url = new URL(req.url || '', `http://${req.headers.host}`);
      const token = url.searchParams.get('token');
      const pairingToken = url.searchParams.get('pairingToken');

      if (!token && !pairingToken) {
        ws.close(4001, 'Authentication token required');
        return;
      }

      let device;
      if (token) {
        device = await prisma.device.findUnique({
          where: { deviceToken: token },
          include: { user: true },
        });
      } else if (pairingToken) {
        // Pairing handshake: generate a permanent deviceToken
        device = await prisma.device.findUnique({
          where: { pairingToken },
          include: { user: true },
        });

        if (device) {
          if (!hasActiveSubscription(device.user)) {
            ws.close(4003, 'Active subscription required to pair Desktop Runner');
            return;
          }
          const newDeviceToken = 'ql_dev_' + crypto.randomBytes(24).toString('hex');
          device = await prisma.device.update({
            where: { id: device.id },
            data: { deviceToken: newDeviceToken, status: 'online' },
            include: { user: true },
          });

          // Send confirmation with permanent token
          ws.send(JSON.stringify({
            type: 'pairing:success',
            deviceToken: newDeviceToken,
            deviceId: device.id,
            deviceName: device.name,
          }));
        }
      }

      if (!device) {
        ws.close(4003, 'Invalid or expired device credentials');
        return;
      }

      if (!hasActiveSubscription(device.user)) {
        ws.close(4003, 'Active subscription required');
        return;
      }

      ws.deviceId = device.id;
      ws.userId = device.userId;
      ws.isAlive = true;
      ws.platform = device.platform;

      // Register active socket (cleanly replace any stale socket for the same device)
      if (!activeDevices.has(device.userId)) {
        activeDevices.set(device.userId, new Map());
      }
      const userDevicesMap = activeDevices.get(device.userId)!;
      const previousSocket = userDevicesMap.get(device.id);
      if (previousSocket && previousSocket !== ws) {
        try {
          previousSocket.terminate();
        } catch {}
      }
      userDevicesMap.set(device.id, ws);

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      // Extract client IP and Geolocation
      const rawForwarded = req.headers['x-forwarded-for'];
      const runnerIp = typeof rawForwarded === 'string'
        ? rawForwarded.split(',')[0].trim()
        : (req.socket.remoteAddress || '127.0.0.1');

      const geo = await resolveGeoLocation(runnerIp, req.headers as any);

      // Update DB presence & location
      await prisma.device.update({
        where: { id: device.id },
        data: {
          status: 'online',
          lastHeartbeat: new Date(),
          ipAddress: runnerIp,
          country: geo.country,
          city: geo.city,
          countryCode: geo.countryCode,
        },
      });

      console.log(`🟢 Desktop Runner Connected: [${device.name}] (${geo.flag} ${geo.city}, ${geo.country}) (User: ${device.user.email})`);

      // 1. Send OTA Selectors ruleset
      ws.send(JSON.stringify({
        type: 'ota:selectors',
        data: CURRENT_OTA_SELECTORS,
      }));

      // 2. Check for Missed / Pending Scheduled Jobs (Reconciliation)
      reconcilePendingJobs(device.userId, device.id);

      // Message Handling
      ws.on('message', async (raw) => {
        try {
          const msg = JSON.parse(raw.toString());

          if (msg.type === 'heartbeat:ping') {
            ws.isAlive = true;
            await prisma.device.update({
              where: { id: ws.deviceId },
              data: { status: 'online', lastHeartbeat: new Date() },
            });
            ws.send(JSON.stringify({ type: 'heartbeat:pong', time: Date.now() }));
          }

          if (msg.type === 'runner:capabilities' && Array.isArray(msg.capabilities)) {
            ws.capabilities = new Set(
              msg.capabilities.filter((c: unknown): c is string => typeof c === 'string')
            );
            console.log(`🧩 Runner [${ws.deviceId}] capabilities: ${Array.from(ws.capabilities).join(', ')}`);
          }

          if (msg.type === 'render:progress' && typeof msg.renderId === 'string') {
            console.log(`🎬 Render #${msg.renderId} Progress: ${msg.message || ''}`);
            const pending = pendingRenders.get(msg.renderId);
            if (pending?.onProgress) {
              pending.onProgress(
                typeof msg.message === 'string' ? msg.message : 'Rendering...',
                typeof msg.percent === 'number' ? msg.percent : undefined
              );
            }
          }

          if (msg.type === 'render:completed' && typeof msg.renderId === 'string') {
            const pending = pendingRenders.get(msg.renderId);
            if (pending) {
              clearTimeout(pending.timer);
              pendingRenders.delete(msg.renderId);
              pending.resolve({
                rendered: Boolean(msg.videoUrl),
                videoUrl: typeof msg.videoUrl === 'string' ? msg.videoUrl : undefined,
                filename: typeof msg.filename === 'string' ? msg.filename : undefined,
                sizeBytes: typeof msg.sizeBytes === 'number' ? msg.sizeBytes : undefined,
              });
            }
          }

          if (msg.type === 'render:failed' && typeof msg.renderId === 'string') {
            const pending = pendingRenders.get(msg.renderId);
            if (pending) {
              clearTimeout(pending.timer);
              pendingRenders.delete(msg.renderId);
              pending.resolve({
                rendered: false,
                code: typeof msg.code === 'string' ? msg.code : 'LOCAL_RENDER_FAILED',
                error: typeof msg.error === 'string' ? msg.error : 'Local render failed.',
              });
            }
          }

          if (msg.type === 'job:progress' && typeof msg.jobId === 'string') {
            console.log(`⏳ Job #${msg.jobId} Progress from Runner: ${msg.message}`);
            if (typeof msg.message === 'string') {
              recordJobLog(msg.jobId, msg.message);
            }
            // Touch updatedAt to prevent watchdog / reconciliation from claiming this actively executing job
            await prisma.job.updateMany({
              where: { id: msg.jobId, status: 'dispatched' },
              data: { updatedAt: new Date() },
            }).catch(() => {});
          }

          if (msg.type === 'job:completed' && typeof msg.jobId === 'string') {
            console.log(`✅ Job #${msg.jobId} Completed by Desktop Runner!`);
            // Check if job was marked as resent
            const existingJob = await prisma.job.findUnique({
              where: { id: msg.jobId },
              select: { result: true },
            }).catch(() => null);
            const isResent = existingJob?.result?.includes('[RESENT]');
            const completionMsg = msg.result || 'Published successfully via Local Runner';
            const finalResult = isResent ? `[RESENT] ${completionMsg}` : completionMsg;

            // Scope the update to jobs THIS device's user owns — a runner must not
            // be able to mutate another tenant's job by guessing an id.
            const scoped = await prisma.job.updateMany({
              where: { id: msg.jobId, post: { campaign: { userId: ws.userId } } },
              data: {
                status: 'completed',
                completedAt: new Date(),
                screenshotUrl: msg.screenshotUrl || null,
                result: finalResult,
              },
            });
            if (scoped.count === 0) {
              console.warn(`⚠️ Device ${ws.deviceId} reported completion for job ${msg.jobId} it does not own — ignored.`);
            } else {
              void notifyIfWorkflowJob(msg.jobId, 'success', {
                resultMessage: finalResult,
                screenshotUrl: typeof msg.screenshotUrl === 'string' ? msg.screenshotUrl : null,
              });
            }
          }

          if (msg.type === 'job:failed' && typeof msg.jobId === 'string') {
            console.error(`❌ Job #${msg.jobId} Failed on Runner: ${msg.error}`);
            // Check if it's a connect job (accountId instead of jobId)
            if (msg.isConnectJob) {
              await prisma.socialAccount.updateMany({
                where: { id: msg.jobId, userId: ws.userId },
                data: { status: 'failed' },
              });
            } else {
              const existingJob = await prisma.job.findUnique({
                where: { id: msg.jobId },
                select: { result: true },
              }).catch(() => null);
              const isResent = existingJob?.result?.includes('[RESENT]');
              const errorMsg = msg.error || 'Execution failed on local runner';
              const finalResult = isResent ? `[RESENT] ${errorMsg}` : errorMsg;

              const scoped = await prisma.job.updateMany({
                where: { id: msg.jobId, post: { campaign: { userId: ws.userId } } },
                data: {
                  status: 'failed',
                  completedAt: new Date(),
                  result: finalResult,
                },
              });

              if (finalResult.includes('[WHATSAPPLESS]')) {
                const phone = extractPhone(finalResult);
                if (phone) {
                  addWhatsappless(phone, finalResult);
                }
              }

              if (scoped.count === 0) {
                console.warn(`⚠️ Device ${ws.deviceId} reported failure for job ${msg.jobId} it does not own — ignored.`);
              } else {
                void notifyIfWorkflowJob(msg.jobId, 'failed', {
                  errorMessage: finalResult,
                });
              }
            }
          }

          if (msg.type === 'job:cancelled' && typeof msg.jobId === 'string') {
            console.error(`🚫 Job #${msg.jobId} Cancelled on Runner: ${msg.error}`);
            if (msg.isConnectJob) {
              await prisma.socialAccount.deleteMany({
                where: { id: msg.jobId, userId: ws.userId },
              });
            }
          }

          if (msg.type === 'job:connect_success' && typeof msg.jobId === 'string') {
            console.log(`✅ [WS] Runner reported connect success for account ${msg.jobId}`);
            
            // Set default destinations depending on platform
            const defaultUrl = msg.platform === 'instagram' ? 'https://www.instagram.com/' : 
                               msg.platform === 'tiktok' ? 'https://www.tiktok.com/upload' : 
                               'https://www.facebook.com/';
                               
            const defaultDest = msg.platform === 'whatsapp' ? [
              { name: 'WhatsApp Status (حالة الواتساب)', url: 'https://web.whatsapp.com/status' },
              { name: 'Direct Customer Chat (محادثة مباشرة)', url: 'https://web.whatsapp.com/send' },
            ] : [{ name: 'Personal Profile (Timeline)', url: defaultUrl }];

            await prisma.socialAccount.updateMany({
              where: { id: msg.jobId, userId: ws.userId },
              data: { 
                status: 'active',
                destinations: defaultDest,
              },
            });
          }

          if (msg.type === 'job:request_dispatch') {
            console.log(`🚀 Runner [${ws.deviceId}] requested dispatch of pending jobs.`);
            await triggerDispatchForUser(ws.userId!, ws.deviceId!);
          }

          if (msg.type === 'job:request_healing' && typeof msg.screenshot === 'string') {
            console.log(`🤖 [WS] Received AI Healing request for job #${msg.jobId}`);
            try {
              const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
              const model = genAI.getGenerativeModel({ model: 'gemini-3.8-flash' });

              const prompt = `You are an expert Playwright automation agent. The automation is currently stuck trying to execute: "${msg.currentStep}".
              The error is: "${msg.error}".
              Look at this screenshot of the browser. Find the element the user needs to interact with.
              Return ONLY a JSON object with this exact format (no markdown, no backticks, no other text):
              {"action": "click", "selector": "CSS selector to click"} OR {"action": "fail", "reason": "why it failed"}.
              CRITICAL: The "selector" MUST be a valid, standard CSS or text selector (e.g., 'span:has-text("Text")' or 'button[aria-label="Post"]'). Do NOT return chained Playwright API methods like '.locator()', '.filter()', or '.first()'.`;

              const imageParts = [
                {
                  inlineData: {
                    data: msg.screenshot,
                    mimeType: "image/jpeg"
                  }
                }
              ];

              const result = await model.generateContent([prompt, ...imageParts]);
              const response = await result.response;
              const text = response.text().replace(/```json/gi, '').replace(/```/g, '').trim();
              
              let aiInstruction;
              try {
                aiInstruction = JSON.parse(text);
              } catch (e) {
                console.error('AI returned invalid JSON:', text);
                aiInstruction = { action: 'fail', reason: 'AI returned invalid JSON' };
              }

              ws.send(JSON.stringify({
                type: 'job:heal_action',
                jobId: msg.jobId,
                instruction: aiInstruction
              }));
            } catch (err: any) {
              console.error('❌ AI Healing failed:', err.message);
              ws.send(JSON.stringify({
                type: 'job:heal_action',
                jobId: msg.jobId,
                instruction: { action: 'fail', reason: err.message }
              }));
            }
          }
          if (msg.type === 'job:request_driver_action' && typeof msg.screenshot === 'string') {
            const driverStart = Date.now();
            const snap = msg.domSnapshot && typeof msg.domSnapshot === 'object' ? msg.domSnapshot : null;
            const elemCount = Array.isArray(snap?.elements) ? snap.elements.length : 0;
            console.log(`🤖 [WS] Received AI Driver request for job #${msg.jobId} (Step ${msg.stepIndex}, DOM elements: ${elemCount})`);
            try {
              const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
              const model = genAI.getGenerativeModel({ 
                model: 'gemini-3.8-flash',
                generationConfig: { 
                  responseMimeType: "application/json",
                  responseSchema: {
                    type: SchemaType.OBJECT,
                    properties: {
                      thought: { type: SchemaType.STRING },
                      action: { type: SchemaType.STRING },
                      elementIndex: { type: SchemaType.INTEGER },
                      x: { type: SchemaType.NUMBER },
                      y: { type: SchemaType.NUMBER },
                      selector: { type: SchemaType.STRING },
                      value: { type: SchemaType.STRING },
                      reason: { type: SchemaType.STRING }
                    },
                    required: ["thought", "action", "selector", "value", "reason"]
                  }
                }
              });

              const domSection = snap
                ? `\nLIVE INTERACTIVE DOM SNAPSHOT (URL: ${snap.url || 'unknown'}, Viewport: ${snap.viewport?.width || 1280}x${snap.viewport?.height || 800}):\n` +
                  (Array.isArray(snap.dialogs) && snap.dialogs.length > 0
                    ? `OPEN MODAL DIALOGS:\n${snap.dialogs.map((d: string, i: number) => `  [Dialog ${i + 1}] ${d}`).join('\n')}\n`
                    : 'OPEN MODAL DIALOGS: none\n') +
                  `VISIBLE INTERACTIVE ELEMENTS (prefer picking by elementIndex!):\n` +
                  (Array.isArray(snap.elements)
                    ? snap.elements
                        .slice(0, 65)
                        .map((e: any) => {
                          const parts = [
                            `[${e.index}]`,
                            e.inDialog ? 'DIALOG' : '',
                            e.tag,
                            e.role ? `role=${e.role}` : '',
                            e.type ? `type=${e.type}` : '',
                            e.ariaLabel ? `aria-label="${e.ariaLabel}"` : '',
                            e.placeholder ? `placeholder="${e.placeholder}"` : '',
                            e.text ? `text="${e.text}"` : '',
                            `pos=(${e.x},${e.y})`,
                            `sel=${e.selector}`,
                          ].filter(Boolean);
                          return '  ' + parts.join(' ');
                        })
                        .join('\n')
                    : '  (none)') +
                  '\n'
                : '\nLIVE INTERACTIVE DOM SNAPSHOT: not available (screenshot only).\n';

              const prompt = `You are an Autonomous AI Browser Driver. Your goal is to guide the browser to achieve the user's objective on a social media platform.
Objective: "${msg.goal}"
Current Step Index: ${msg.stepIndex}
History of actions taken so far: ${JSON.stringify(msg.history)}
${domSection}
Look at BOTH the screenshot AND the LIVE INTERACTIVE DOM SNAPSHOT above.
Return ONLY a valid JSON object matching this schema:
{
  "thought": "Briefly explain what you see (including any blocking dialog) and your next move.",
  "action": "click" | "click_at" | "type" | "upload" | "wait" | "done" | "fail",
  "elementIndex": 1,
  "x": 0,
  "y": 0,
  "selector": "Best resilient selector from the snapshot (e.g. svg[aria-label=\"Post\"]).",
  "value": "The text to type if action is 'type', otherwise empty.",
  "reason": "If action is 'fail', explain why."
}

CRITICAL RULES:
1. PREFERRED: Pick the exact element from the DOM snapshot by setting "elementIndex" (integer) AND copying its "selector"! That guarantees Playwright clicks the exact visible element without hidden-duplicate errors.
2. If you need to click a spot visible only in the screenshot and missing from the snapshot, use action "click_at" with pixel coordinates "x" and "y".
3. Never use obfuscated classes (e.g. 'x1i10hfl').
4. INSTAGRAM RULES:
   - First dismiss any "Turn on Notifications" or "Save your login info" dialog by clicking "Not Now" / "ليس الآن" (it will appear tagged DIALOG at the top of the snapshot).
   - To open the Create Post modal, look for svg[aria-label="Post"], svg[aria-label="New post"], or aria-label="Create" in the left navigation rail (pos x < 100). Note: Instagram 2026 renamed "New post" to "Post"!
   - If a submenu pops up, click "Post" / "منشور".
   - Upload media using the input[type="file"] element inside the dialog.
   - Click "Next" / "التالي" twice (Crop -> Filter -> Caption).
   - Type caption into the caption textbox inside the dialog, then click "Share" / "مشاركة".
5. WHATSAPP WEB STATUS RULES (CRITICAL):
   - NEVER click 'My status' or 'حالتي' to create a new status (that opens the viewer).
   - Click Add Status button ('button[aria-label="Add Status" i]' / 'button[aria-label*="حالة" i]').
   - Then choose 'Photos & videos' / 'الصور ومقاطع الفيديو' for images, or 'Text' / 'نص' for text.
   - Type caption and click the send icon.
6. FACEBOOK RULES (English & Arabic):
   - Open composer ('What's on your mind' / 'بما تفكر' / 'بم تفكر'), attach image via input[type="file"], type text, click Post / نشر.
7. If goal is fully achieved (post published and modal closed), return action "done".
8. If page is still loading/spinning, return action "wait".`;

              const imageParts = [
                {
                  inlineData: {
                    data: msg.screenshot,
                    mimeType: "image/jpeg"
                  }
                }
              ];

              const result = await model.generateContent([prompt, ...imageParts]);
              const response = await result.response;
              const text = response.text().replace(/```json/gi, '').replace(/```/g, '').trim();
              console.log(`✅ [WS] AI Driver replied for #${msg.jobId} step ${msg.stepIndex} in ${Date.now() - driverStart}ms`);
              
              let aiInstruction;
              try {
                aiInstruction = JSON.parse(text);
              } catch (e) {
                console.error('AI returned invalid JSON:', text);
                aiInstruction = { action: 'fail', reason: `Invalid JSON: ${text.substring(0, 100)}`, thought: 'Failed to parse JSON' };
              }

              ws.send(JSON.stringify({
                type: 'job:driver_action',
                jobId: msg.jobId,
                instruction: aiInstruction
              }));
            } catch (err: any) {
              console.error(`❌ AI Driver failed after ${Date.now() - driverStart}ms:`, err.message);
              ws.send(JSON.stringify({
                type: 'job:driver_action',
                jobId: msg.jobId,
                instruction: { action: 'fail', reason: err.message, thought: 'API error occurred.' }
              }));
            }
          }
        } catch (e: any) {
          console.error('Error handling WebSocket message:', e.message);
        }
      });

      ws.on('close', async () => {
        if (ws.userId && ws.deviceId) {
          const userMap = activeDevices.get(ws.userId);
          if (userMap && userMap.get(ws.deviceId) === ws) {
            userMap.delete(ws.deviceId);
            if (userMap.size === 0) activeDevices.delete(ws.userId);
            await prisma.device.update({
              where: { id: ws.deviceId },
              data: { status: 'offline' },
            }).catch(() => {});
            // Fail any in-flight local renders owned by this disconnected device immediately
            for (const [renderId, entry] of pendingRenders.entries()) {
              if (entry.deviceId === ws.deviceId) {
                clearTimeout(entry.timer);
                pendingRenders.delete(renderId);
                entry.resolve({
                  rendered: false,
                  code: 'RUNNER_DISCONNECTED',
                  error: 'Desktop Runner disconnected during local video render.',
                });
              }
            }
            console.log(`🔴 Desktop Runner Disconnected: ID ${ws.deviceId}`);
          } else {
            console.log(`♻️ Ignored stale socket close for reconnected device: ID ${ws.deviceId}`);
          }
        }
      });
    } catch (err: any) {
      console.error('WebSocket connection error:', err.message);
      ws.close(4000, 'Server error');
    }
  });

  // Heartbeat interval to prune dead sockets every 30s
  setInterval(() => {
    wss.clients.forEach((ws: AuthenticatedSocket) => {
      if (ws.isAlive === false) {
        return ws.terminate();
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);
}

// Function to dispatch a signed job payload to the user's active desktop runner
export async function dispatchJobToLocalRunner(userId: string, jobData: any): Promise<boolean> {
  const userDevices = activeDevices.get(userId);
  if (!userDevices || userDevices.size === 0) {
    return false; // No device currently online
  }

  // Find the first available active socket
  let targetSocket: AuthenticatedSocket | null = null;
  let targetDeviceId: string | null = null;
  
  for (const [deviceId, socket] of userDevices.entries()) {
    if (socket.readyState === WebSocket.OPEN) {
      targetSocket = socket;
      targetDeviceId = deviceId;
      break;
    }
  }

  if (!targetSocket || !targetDeviceId) {
    return false;
  }

  const deviceId = targetDeviceId;
  const socket = targetSocket;

  // ATOMIC CLAIM — flip pending (or stale dispatched > 180s) -> dispatched before sending.
  const staleThreshold = new Date(Date.now() - 180_000);
  const claim = await prisma.job.updateMany({
    where: { 
      id: jobData.id, 
      OR: [
        { status: 'pending' },
        { status: 'dispatched', updatedAt: { lt: staleThreshold } }
      ]
    },
    data: { status: 'dispatched', updatedAt: new Date() },
  });
  if (claim.count === 0) {
    console.log(`⏭️ Job ${jobData.id} not pending or already claimed — skipping runner dispatch.`);
    return false;
  }

  // Security: Generate HMAC signature with timestamp TTL (30 seconds)
  const timestamp = Date.now();
  const nonce = crypto.randomBytes(16).toString('hex');
  const payloadString = JSON.stringify(jobData);
  
  // Fetch deviceToken directly from DB to sign the payload securely
  const deviceRecord = await prisma.device.findUnique({ where: { id: deviceId } });
  const secret = deviceRecord?.deviceToken;
  if (!secret) {
    console.error(`❌ Cannot sign runner dispatch: no deviceToken found for device ${deviceId}.`);
    return false;
  }
  
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${nonce}:${timestamp}:${payloadString}`)
    .digest('hex');

  socket.send(JSON.stringify({
    type: 'job:dispatch',
    nonce,
    timestamp,
    signature,
    payload: jobData,
  }), async (err) => {
    if (err) {
      console.error(`❌ [Gateway] Failed to transmit job #${jobData.id} to runner:`, err.message);
      await prisma.job.updateMany({
        where: { id: jobData.id, status: 'dispatched' },
        data: { status: 'pending', updatedAt: new Date() },
      });
    }
  });

  recordJobLog(jobData.id, `Dispatched to Desktop Runner (${jobData.platform?.toUpperCase() || 'NODE'})`);
  console.log(`🚀 Dispatched signed job #${jobData.id} to Desktop Runner [${deviceId}]`);
  return true;
}

// Check device status helper
export function isUserDeviceOnline(userId: string): boolean {
  const userDevices = activeDevices.get(userId);
  return !!userDevices && userDevices.size > 0;
}

export function findOnlineRenderRunner(userId: string): { deviceId: string; socket: AuthenticatedSocket } | null {
  const userDevices = activeDevices.get(userId);
  if (!userDevices || userDevices.size === 0) return null;
  for (const [deviceId, socket] of userDevices.entries()) {
    if (socket.readyState === WebSocket.OPEN && socket.capabilities?.has('reel_video')) {
      return { deviceId, socket };
    }
  }
  return null;
}

export async function dispatchRenderToLocalRunner(
  userId: string,
  script: Record<string, any>,
  onProgress?: (message: string, percent?: number) => void
): Promise<{
  rendered: boolean;
  videoUrl?: string;
  filename?: string;
  sizeBytes?: number;
  code?: string;
  error?: string;
}> {
  const target = findOnlineRenderRunner(userId);
  if (!target) {
    return {
      rendered: false,
      code: 'NO_RENDER_RUNNER',
      error: 'No online Desktop Runner advertises reel_video capability.',
    };
  }

  const deviceRecord = await prisma.device.findUnique({ where: { id: target.deviceId } });
  const secret = deviceRecord?.deviceToken;
  if (!secret) {
    return {
      rendered: false,
      code: 'RUNNER_AUTH_MISSING',
      error: 'Device token missing for render signing.',
    };
  }

  const renderId = crypto.randomUUID();
  const { uploadUrl } = createRenderUploadUrl(renderId);
  const payload = {
    renderId,
    script,
    uploadUrl,
    timeoutMs: RENDER_DISPATCH_TIMEOUT_MS,
  };
  const nonce = crypto.randomBytes(16).toString('hex');
  const timestamp = Date.now();
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${nonce}:${timestamp}:${JSON.stringify(payload)}`)
    .digest('hex');

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingRenders.delete(renderId);
      resolve({
        rendered: false,
        code: 'LOCAL_RENDER_TIMEOUT',
        error: `Local runner render timed out after ${Math.round(RENDER_DISPATCH_TIMEOUT_MS / 1000)}s.`,
      });
    }, RENDER_DISPATCH_TIMEOUT_MS + 15_000);

    pendingRenders.set(renderId, { deviceId: target.deviceId, onProgress, resolve, timer });

    target.socket.send(
      JSON.stringify({
        type: 'render:dispatch',
        nonce,
        timestamp,
        signature,
        payload,
      }),
      (err) => {
        if (err) {
          clearTimeout(timer);
          pendingRenders.delete(renderId);
          resolve({
            rendered: false,
            code: 'RENDER_SEND_FAILED',
            error: err.message,
          });
        }
      }
    );
  });
}

export async function dispatchConnectJobToLocalRunner(userId: string, accountId: string, platform: string): Promise<boolean> {
  const userDevices = activeDevices.get(userId);
  if (!userDevices || userDevices.size === 0) {
    return false; // No device currently online
  }

  // Find the first available active socket
  let targetSocket: AuthenticatedSocket | null = null;
  let targetDeviceId: string | null = null;
  
  for (const [deviceId, socket] of userDevices.entries()) {
    if (socket.readyState === WebSocket.OPEN) {
      targetSocket = socket;
      targetDeviceId = deviceId;
      break;
    }
  }

  if (!targetSocket || !targetDeviceId) {
    return false;
  }

  const deviceId = targetDeviceId;
  const socket = targetSocket;

  // Security: Generate HMAC signature with timestamp TTL (30 seconds)
  const timestamp = Date.now();
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = { accountId, platform, type: 'connect' };
  const payloadString = JSON.stringify(payload);
  
  // Fetch deviceToken directly from DB to sign the payload securely
  const deviceRecord = await prisma.device.findUnique({ where: { id: deviceId } });
  const secret = deviceRecord?.deviceToken;
  if (!secret) {
    console.error(`❌ Cannot sign connect dispatch: no deviceToken found for device ${deviceId}.`);
    return false;
  }
  
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${nonce}:${timestamp}:${payloadString}`)
    .digest('hex');

  socket.send(JSON.stringify({
    type: 'job:connect',
    nonce,
    timestamp,
    signature,
    payload,
  }));

  console.log(`🚀 Dispatched connect job for account #${accountId} to Desktop Runner [${deviceId}]`);
  return true;
}

// Missed & Stuck Jobs Reconciliation
async function reconcilePendingJobs(userId: string, deviceId: string) {
  try {
    const staleThreshold = new Date(Date.now() - 180_000);
    const pendingCount = await prisma.job.count({
      where: {
        OR: [
          { status: 'pending' },
          { status: 'dispatched', updatedAt: { lt: staleThreshold } },
        ],
        post: { campaign: { userId } },
      }
    });

    if (pendingCount > 0) {
      console.log(`🔄 User ${userId} has ${pendingCount} pending/stuck job(s). Sending sync_pending...`);
      const userDevices = activeDevices.get(userId);
      if (userDevices && userDevices.has(deviceId)) {
        userDevices.get(deviceId)!.send(JSON.stringify({
          type: 'job:sync_pending',
          count: pendingCount
        }));
      }
    }
  } catch (err: any) {
    console.error('Error during missed jobs reconciliation:', err.message);
  }
}

async function triggerDispatchForUser(userId: string, deviceId: string) {
  try {
    const staleThreshold = new Date(Date.now() - 180_000);
    const pendingJobs = await prisma.job.findMany({
      where: {
        OR: [
          { status: 'pending' },
          { status: 'dispatched', updatedAt: { lt: staleThreshold } },
        ],
        post: { campaign: { userId } },
      },
      include: {
        post: true,
        socialAccount: true,
      },
      take: 10,
    });

    for (const job of pendingJobs) {
      await dispatchJobToLocalRunner(userId, {
        id: job.id,
        postId: job.postId,
        content: job.post.content,
        mediaUrls: job.post.mediaUrls,
        targetUrl: job.targetUrl,
        platform: job.socialAccount.platform,
        socialAccountId: job.socialAccountId,
      });
    }
  } catch (err: any) {
    console.error('Error triggering dispatch:', err.message);
  }
}
