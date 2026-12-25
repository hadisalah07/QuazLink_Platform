export interface LocalTask {
  id: string;
  jobData: any;
  dispatchedAt: number;
}

export class LocalJobQueue {
  // Single-slot FIFO: exactly one job runs at a time (anti-detection + resource safety).
  // Hard cap on how many jobs may wait, so a dispatch flood can't grow memory unbounded.
  private static readonly MAX_QUEUE_DEPTH = 100;
  private static readonly BURST_WINDOW_MS = 10 * 60 * 1000; // 10 minutes rolling window
  private static readonly BURST_THRESHOLD = 10; // Escalate cooldown after 10 WhatsApp jobs in 10 min

  private queue: LocalTask[] = [];
  private isProcessing = false;
  private isCoolingDown = false;
  private cooldownTimer: NodeJS.Timeout | null = null;
  private lastWhatsAppEndAt = 0;
  private recentWhatsAppTimestamps: number[] = [];
  private executorFn: (task: LocalTask) => Promise<void>;
  private onLog?: (message: string, type?: 'highlight' | 'success' | 'warn' | 'red') => void;

  constructor(
    executor: (task: LocalTask) => Promise<void>,
    onLog?: (message: string, type?: 'highlight' | 'success' | 'warn' | 'red') => void
  ) {
    this.executorFn = executor;
    this.onLog = onLog;
  }

  /**
   * Enqueue a task. Returns false if the queue is at capacity and the task was rejected — the
   * caller should report job:failed so the cloud doesn't keep waiting on a dropped job.
   */
  public enqueue(task: LocalTask): boolean {
    if (this.queue.length >= LocalJobQueue.MAX_QUEUE_DEPTH) {
      console.warn(`⛔ [LocalQueue] Queue full (${this.queue.length}). Rejecting task #${task.id}.`);
      return false;
    }
    this.queue.push(task);
    console.log(`📥 [LocalQueue] Enqueued task #${task.id}. Queue depth: ${this.queue.length}`);
    this.processNext();
    return true;
  }

  /**
   * Clear pending tasks and cancel any scheduled anti-ban cooldown timer (used on cleanup/unpair/update).
   */
  public clear(): void {
    if (this.cooldownTimer) {
      clearTimeout(this.cooldownTimer);
      this.cooldownTimer = null;
    }
    this.isCoolingDown = false;
    if (this.queue.length > 0) {
      console.log(`🧹 [LocalQueue] Cleared ${this.queue.length} pending queued task(s).`);
      this.queue = [];
    }
  }

  private getRequiredWhatsAppCooldownMs(): { waitMs: number; isBurst: boolean } {
    const now = Date.now();
    this.recentWhatsAppTimestamps = this.recentWhatsAppTimestamps.filter(
      (ts) => now - ts < LocalJobQueue.BURST_WINDOW_MS
    );

    if (this.lastWhatsAppEndAt === 0) {
      return { waitMs: 0, isBurst: false };
    }

    const elapsed = now - this.lastWhatsAppEndAt;
    const isBurst = this.recentWhatsAppTimestamps.length >= LocalJobQueue.BURST_THRESHOLD;
    // Standard human gap: 5-12s; Burst gap (>=10 sends in 10 min): 15-30s
    const minTarget = isBurst ? 15_000 : 5_000;
    const maxTarget = isBurst ? 30_000 : 12_000;
    const targetGap = Math.floor(minTarget + Math.random() * (maxTarget - minTarget));
    const remaining = targetGap - elapsed;
    return { waitMs: remaining > 0 ? remaining : 0, isBurst };
  }

  private async processNext() {
    if (this.isProcessing || this.isCoolingDown || this.queue.length === 0) {
      return;
    }

    const nextTask = this.queue[0];
    const nextPlatform = String(nextTask?.jobData?.platform || '').toLowerCase().trim();

    // Enforce adaptive WhatsApp Anti-Ban cooldown even when tasks arrive sequentially one by one
    if (nextPlatform === 'whatsapp') {
      const { waitMs, isBurst } = this.getRequiredWhatsAppCooldownMs();
      if (waitMs > 0) {
        this.isCoolingDown = true;
        const sec = Math.max(1, Math.round(waitMs / 1000));
        const msg = isBurst
          ? `🛡️ [Anti-Ban] Burst guard active (${this.recentWhatsAppTimestamps.length} WA sends / 10m). Cooling down ${sec}s...`
          : `⏳ [Anti-Ban] Human pacing cooldown: waiting ${sec}s before next WhatsApp task...`;
        console.log(msg);
        this.onLog?.(msg, isBurst ? 'warn' : 'highlight');
        this.cooldownTimer = setTimeout(() => {
          this.cooldownTimer = null;
          this.isCoolingDown = false;
          this.processNext();
        }, waitMs);
        return;
      }
    }

    this.isProcessing = true;
    const task = this.queue.shift()!;
    const taskPlatform = String(task?.jobData?.platform || '').toLowerCase().trim();

    try {
      console.log(`▶️ [LocalQueue] Starting execution of task #${task.id}`);
      await this.executorFn(task);
    } catch (err: any) {
      console.error(`❌ [LocalQueue] Task #${task.id} execution failed:`, err.message);
    } finally {
      this.isProcessing = false;
      if (taskPlatform === 'whatsapp') {
        const finishedAt = Date.now();
        this.lastWhatsAppEndAt = finishedAt;
        this.recentWhatsAppTimestamps.push(finishedAt);
      }

      // If more tasks are waiting: WhatsApp uses adaptive cooldown above; non-WA uses 5-15s jitter
      if (this.queue.length > 0) {
        const upcomingPlatform = String(this.queue[0]?.jobData?.platform || '').toLowerCase().trim();
        if (upcomingPlatform === 'whatsapp') {
          this.processNext();
        } else {
          this.isCoolingDown = true;
          const jitterMs = Math.floor(Math.random() * 10000) + 5000;
          console.log(`⏳ [LocalQueue] Cooling off for ${Math.round(jitterMs / 1000)}s before next task...`);
          this.cooldownTimer = setTimeout(() => {
            this.cooldownTimer = null;
            this.isCoolingDown = false;
            this.processNext();
          }, jitterMs);
        }
      }
    }
  }

  public getDepth(): number {
    return this.queue.length;
  }

  public getStatus() {
    return {
      isProcessing: this.isProcessing || this.isCoolingDown,
      pendingCount: this.queue.length,
    };
  }
}
