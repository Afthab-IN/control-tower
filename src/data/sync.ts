import type { ChangeEvent } from './repo';

/**
 * Cross-tab live sync. After every committed write the tab posts a small message on a
 * BroadcastChannel; other tabs reload their snapshot from IndexedDB and show who changed what.
 * Only metadata travels on the channel (never evidence files), and it never leaves the browser.
 */
export interface SyncMessage extends ChangeEvent {
  type: 'changed';
  tabId: string;
  at: number;
}

export const TAB_ID = Math.random().toString(36).slice(2, 10);
const CHANNEL = 'control-tower-sync';

type Listener = (msg: SyncMessage, remote: boolean) => void;

class SyncBus {
  private channel: BroadcastChannel | null =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
  private listeners = new Set<Listener>();
  readonly supported = this.channel !== null;

  constructor() {
    this.channel?.addEventListener('message', (ev: MessageEvent<SyncMessage>) => {
      const msg = ev.data;
      if (!msg || msg.type !== 'changed' || msg.tabId === TAB_ID) return;
      this.listeners.forEach((l) => l(msg, true));
    });
  }

  publish(change: ChangeEvent): void {
    const msg: SyncMessage = { ...change, type: 'changed', tabId: TAB_ID, at: Date.now() };
    this.listeners.forEach((l) => l(msg, false));
    this.channel?.postMessage(msg);
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export const bus = new SyncBus();
