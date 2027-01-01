import {
  generateAndRenderVideoAd,
  type VideoAdOptions,
  type VideoAdProductInput,
  type VideoAdScript,
} from '../videoAdService';

export const REEL_VIDEO_NODE_ID = 'reel_video' as const;

export interface ReelVideoNodeInput {
  product: VideoAdProductInput;
  options?: VideoAdOptions;
  context?: {
    workflowId?: string;
    userId?: string;
    source?: 'workflow' | 'api' | 'runner';
  };
}

export interface ReelVideoNodeResult {
  node: typeof REEL_VIDEO_NODE_ID;
  success: boolean;
  rendered: boolean;
  videoUrl?: string;
  filename?: string;
  sizeBytes?: number;
  durationSec: number;
  elapsedMs: number;
  script: VideoAdScript;
  code?: string;
  error?: string;
}

/**
 * Isolated AI Reel / Video Ad Node (API runtime).
 * Completely decoupled from WhatsApp, Facebook, Instagram, and TikTok nodes.
 * Responsible solely for generating the AI video script and rendering the MP4 asset.
 */
export class ReelVideoNode {
  public readonly nodeId = REEL_VIDEO_NODE_ID;

  public async execute(input: ReelVideoNodeInput): Promise<ReelVideoNodeResult> {
    const startedAt = Date.now();
    const tag = input.context?.workflowId
      ? `[ReelVideoNode][wf:${input.context.workflowId}]`
      : `[ReelVideoNode]`;

    const title = String(input.product?.title || '').trim() || 'منتج مميز';
    console.log(`${tag} Executing isolated node for "${title.slice(0, 48)}"`);

    try {
      const res = await generateAndRenderVideoAd(
        {
          ...input.product,
          title,
        },
        input.options || {}
      );

      const elapsedMs = Date.now() - startedAt;
      if (res.rendered && res.videoUrl) {
        console.log(`${tag} Rendered MP4 in ${elapsedMs}ms (${res.sizeBytes || 0} bytes)`);
      } else {
        console.warn(`${tag} Completed without MP4 (${res.code || 'UNKNOWN'}) in ${elapsedMs}ms`);
      }

      return {
        node: this.nodeId,
        ...res,
        elapsedMs,
      };
    } catch (err: any) {
      const elapsedMs = Date.now() - startedAt;
      const message = err?.message || String(err);
      console.error(`${tag} Unexpected failure after ${elapsedMs}ms: ${message}`);
      throw err;
    }
  }
}

export const reelVideoNode = new ReelVideoNode();
