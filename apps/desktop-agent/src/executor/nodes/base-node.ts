import { Page, BrowserContext } from 'playwright';

export interface NodeExecutionParams {
  jobId: string;
  content: string;
  images: string[];
  targetUrl?: string;
  socialAccountId: string;
  context: BrowserContext;
  page: Page;
  otaSelectors?: any;
  abortSignal?: AbortSignal;
  isWarmSession?: boolean;
  onProgress: (msg: string) => void;
  requestDriverAction?: (
    screenshotBase64: string,
    goal: string,
    stepIndex: number,
    history: any[],
    domSnapshot?: any
  ) => Promise<any>;
}

export type WhatsAppSafetySignal = 'banned' | 'logged_out' | 'whatsapp_rejected';

export interface NodeExecutionResult {
  success: boolean;
  resultMessage?: string;
  screenshotBase64?: string;
  error?: string;
  safetySignal?: WhatsAppSafetySignal;
}

export interface IPlatformNode {
  readonly platform: string;
  execute(params: NodeExecutionParams): Promise<NodeExecutionResult>;
}
