import { IPlatformNode } from './base-node';
import { FacebookNode } from './facebook-node';
import { InstagramNode } from './instagram-node';
import { WhatsAppNode } from './whatsapp-node';
import { TikTokNode } from './tiktok-node';
import { FacebookReelNode } from './facebook-reel-node';
import { ReelVideoNode } from './reel-video-node';
import { MacroCache } from '../macro-cache';
import { WhatsapplessStore } from '../whatsappless-store';

export class PlatformNodeRegistry {
  private nodes: Map<string, IPlatformNode> = new Map();

  constructor(macroCache: MacroCache, whatsapplessStore?: WhatsapplessStore) {
    this.registerNode(new FacebookNode(macroCache));
    this.registerNode(new InstagramNode(macroCache));
    this.registerNode(new WhatsAppNode(macroCache, whatsapplessStore));
    this.registerNode(new TikTokNode(macroCache));
    this.registerNode(new FacebookReelNode());
    this.registerNode(new ReelVideoNode());
  }

  public registerNode(node: IPlatformNode): void {
    this.nodes.set(node.platform.toLowerCase(), node);
  }

  public getNode(platform: string): IPlatformNode {
    const key = (platform || '').toLowerCase().trim();
    const node = this.nodes.get(key);
    if (!node) {
      throw new Error(
        `[PlatformNodeRegistry] Platform '${platform}' is not supported or has no isolated node. Available: ${Array.from(
          this.nodes.keys()
        ).join(', ')}`
      );
    }
    return node;
  }

  public hasNode(platform: string): boolean {
    return this.nodes.has((platform || '').toLowerCase().trim());
  }

  public getSupportedPlatforms(): string[] {
    return Array.from(this.nodes.keys());
  }
}
