import { audioPlayer } from './browser-audio-player';

/** Local simulation cues only; never contacts a payment provider. */
export type ShopCheckoutCue =
  'checkout-guide' | 'confirm-guide' | 'alipay-receipt' | 'wechat-receipt';

export class ShopCheckoutAudio {
  private active: AbortController | null = null;
  private last: ShopCheckoutCue | null = null;

  async play(cue: ShopCheckoutCue): Promise<void> {
    this.stop();
    this.last = cue;
    const request = new AbortController();
    this.active = request;
    try {
      await audioPlayer.playClip(`/shop/${cue}.wav`, request.signal);
    } catch (error) {
      if (!request.signal.aborted && !(error instanceof Error && error.name === 'AbortError'))
        throw error;
    } finally {
      if (this.active === request) this.active = null;
    }
  }

  replay(): Promise<void> {
    if (!this.last) return Promise.reject(new Error('No checkout cue'));
    return this.play(this.last);
  }

  stop(): void {
    this.active?.abort();
    this.active = null;
  }
}
