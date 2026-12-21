import type { DemesneClient } from "@demesne/client";
import type { BreakageSignal } from "@demesne/protocol";

/// Breakage alerts: notices when something newly breaks (a check starts
/// failing, CI on the default branch turns red, an open PR's CI fails). Only
/// transitions alert. Nothing here costs tokens: alerts are collected from
/// facts, no model call.

export interface BreakageState {
  /// Newly broken, waiting for Not now / Never for this.
  signals: BreakageSignal[];
}

const LOCAL_EVERY = 2 * 60_000, GITHUB_EVERY = 5 * 60_000;
export const neverAlert = (signal: Pick<BreakageSignal, "title">) => `Never alert: ${signal.title}`;

export class BreakageWatch {
  state: BreakageState = { signals: [] };
  /// Urgent signals at the last check; null until the first (the baseline).
  private seen: Map<string, BreakageSignal> | null = null;
  private lastGitHub = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private checking = false;
  private unsupported = false;

  constructor(private readonly options: {
    client: () => DemesneClient;
    workspace: () => string;
    publish: () => void;
    /// A turn is running here: alerts wait for a pause.
    busy: () => boolean;
    vetoes: () => string[];
    veto: (text: string) => void;
  }) {}

  async start() {
    this.stop();
    this.seen = null; this.lastGitHub = 0; this.unsupported = false;
    try {
      await this.check();
      this.options.publish();
    } catch { this.unsupported = true; return; }
    this.timer = setInterval(() => void this.check(), LOCAL_EVERY);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /// Looks for new breakages; GitHub at most every five minutes.
  async check() {
    if (this.unsupported || this.checking || this.options.busy()) return;
    this.checking = true;
    try {
      const gh = Date.now() - this.lastGitHub >= GITHUB_EVERY;
      const { signals } = await this.options.client().breakageAlerts({ workspace: this.options.workspace(), ...(gh ? { gh: true } : {}) });
      if (gh) this.lastGitHub = Date.now();
      const current = new Map(signals.map((signal) => [signal.id, signal]));
      // A local-only check can't see GitHub: keep what it last showed.
      if (!gh) for (const [id, signal] of this.seen ?? []) if (signal.source === "github") current.set(id, signal);
      const previous = this.seen;
      this.seen = current;
      if (!previous) return;
      const vetoes = new Set(this.options.vetoes());
      const fresh = [...current.values()].filter((signal) => !previous.has(signal.id) && !vetoes.has(neverAlert(signal)));
      // Anything that recovered on its own leaves the card.
      const still = this.state.signals.filter((signal) => current.has(signal.id));
      const next = [...still, ...fresh.filter((signal) => !still.some((item) => item.id === signal.id))].slice(0, 5);
      if (JSON.stringify(next) !== JSON.stringify(this.state.signals)) { this.state.signals = next; this.options.publish(); }
    } catch { /* offline, or an older daemon */ }
    finally { this.checking = false; }
  }

  async handle(method: string, _args: Record<string, unknown>) {
    if (method === "breakage-dismiss") { this.state.signals = []; return this.options.publish(); }
    if (method === "breakage-never") {
      for (const signal of this.state.signals) this.options.veto(neverAlert(signal));
      this.state.signals = [];
      return this.options.publish();
    }
  }
}
