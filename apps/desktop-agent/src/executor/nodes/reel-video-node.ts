import { IPlatformNode, NodeExecutionParams, NodeExecutionResult } from './base-node';

/**
 * Isolated AI Reel / Video Ad Node (Desktop Runner runtime).
 * Registered separately from WhatsApp, Facebook, Instagram, and TikTok nodes.
 * Does NOT interact with social browser sessions, cookies, or DOM selectors.
 */
export class ReelVideoNode implements IPlatformNode {
  public readonly platform = 'reel_video';

  public async execute(params: NodeExecutionParams): Promise<NodeExecutionResult> {
    const { jobId, onProgress, abortSignal } = params;

    if (abortSignal?.aborted) {
      return {
        success: false,
        error: 'Job aborted before reel_video node execution.',
      };
    }

    onProgress(`[ReelVideoNode] Initialized isolated node (job: ${jobId})`);

    // Future local Runner render offload hook: keeps render execution
    // strictly separated from social publishing nodes.
    return {
      success: false,
      error:
        'Local desktop rendering for reel_video is not enabled yet. Cloud/API ReelVideoNode currently handles MP4 generation.',
    };
  }
}
