import { config } from '../../config/env';

/**
 * Serializes all outbound LinkedIn requests and enforces a minimum spacing
 * between them. LinkedIn's anti-automation defenses key heavily on request
 * burstiness from a single session, so this is the single most important
 * piece of "don't get the account flagged" hygiene in this codebase - far
 * more effective than clever headers.
 *
 * A tiny amount of random jitter is added on top of the configured minimum
 * so requests don't land at a perfectly mechanical cadence.
 */
class RequestGate {
  private queue: Promise<unknown> = Promise.resolve();
  private lastRequestAt = 0;

  schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(() => this.waitForSlot()).then(task);
    // Swallow rejections in the chain itself so one failed call doesn't
    // permanently wedge the queue for subsequent callers; the real error
    // still propagates to whoever awaited `run`.
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async waitForSlot(): Promise<void> {
    const minInterval = config.outbound.minRequestIntervalMs;
    const jitter = Math.floor(Math.random() * 250);
    const elapsed = Date.now() - this.lastRequestAt;
    const wait = Math.max(0, minInterval + jitter - elapsed);
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    this.lastRequestAt = Date.now();
  }
}

export const linkedInRequestGate = new RequestGate();
