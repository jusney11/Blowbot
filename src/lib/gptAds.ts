/**
 * Legitimate Google Publisher Tag (GPT) Rewarded Web Ad Integration
 * Uses official https://securepubads.g.doubleclick.net/tag/js/gpt.js OutOfPageFormat.REWARDED slots.
 * Never fabricates ad completions — rewards are only granted when Google Ad Manager fires `rewardedSlotGranted`.
 */

interface GptSlot {
  addService(service: unknown): GptSlot;
}

interface GptRewardedSlotReadyEvent {
  slot: GptSlot;
  makeRewardedVisible(): void;
}

interface GptRewardedSlotGrantedEvent {
  slot: GptSlot;
  payload?: { amount?: number; type?: string };
}

interface GptRewardedSlotClosedEvent {
  slot: GptSlot;
}

interface GptSlotRenderEndedEvent {
  slot: GptSlot;
  isEmpty: boolean;
}

interface GptPubAdsService {
  addEventListener(
    eventType: 'rewardedSlotReady',
    listener: (event: GptRewardedSlotReadyEvent) => void
  ): void;
  addEventListener(
    eventType: 'rewardedSlotGranted',
    listener: (event: GptRewardedSlotGrantedEvent) => void
  ): void;
  addEventListener(
    eventType: 'rewardedSlotClosed',
    listener: (event: GptRewardedSlotClosedEvent) => void
  ): void;
  addEventListener(
    eventType: 'slotRenderEnded',
    listener: (event: GptSlotRenderEndedEvent) => void
  ): void;
  removeEventListener(eventType: string, listener: (...args: never[]) => void): void;
}

interface GoogleTagWindow {
  googletag?: {
    cmd: Array<() => void>;
    enums?: {
      OutOfPageFormat?: {
        REWARDED?: unknown;
      };
    };
    pubads(): GptPubAdsService;
    enableServices(): void;
    defineOutOfPageSlot(adUnitPath: string, format: unknown): GptSlot | null;
    display(slot: GptSlot): void;
    destroySlots(slots?: GptSlot[]): boolean;
  };
}

let gptScriptPromise: Promise<void> | null = null;

export function isValidGamAdUnitPath(adUnitPath: string): boolean {
  const trimmed = adUnitPath.trim();
  return /^\/[0-9]+\/[a-zA-Z0-9_\-/]+$/.test(trimmed);
}

export function loadGooglePublisherTag(): Promise<void> {
  if (gptScriptPromise) return gptScriptPromise;

  gptScriptPromise = new Promise((resolve, reject) => {
    const win = window as unknown as GoogleTagWindow;
    win.googletag =
      win.googletag ||
      ({ cmd: [] as Array<() => void> } as unknown as NonNullable<GoogleTagWindow['googletag']>);

    const existing = document.querySelector('script[data-vauls-gpt="true"]');
    if (existing) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.vaulsGpt = 'true';
    script.onload = () => resolve();
    script.onerror = () => {
      gptScriptPromise = null;
      reject(
        new Error(
          'Unable to load Google Publisher Tag (gpt.js). Disable ad blockers and verify internet connectivity.'
        )
      );
    };
    document.head.appendChild(script);
  });

  return gptScriptPromise;
}

export interface RewardedAdPlaybackResult {
  granted: boolean;
  reason?: string;
}

export async function showVerifiedRewardedAd(
  adUnitPath: string,
  onAdStarted?: () => void
): Promise<RewardedAdPlaybackResult> {
  if (!isValidGamAdUnitPath(adUnitPath)) {
    throw new Error(
      'Invalid Google Ad Manager Rewarded Ad Unit format. Expected "/networkCode/adUnitName".'
    );
  }

  await loadGooglePublisherTag();

  return new Promise<RewardedAdPlaybackResult>((resolve) => {
    const win = window as unknown as GoogleTagWindow;
    const googletag = win.googletag;
    if (!googletag) {
      resolve({ granted: false, reason: 'Google Publisher Tag failed to initialize.' });
      return;
    }

    googletag.cmd.push(() => {
      const rewardedFormat = googletag.enums?.OutOfPageFormat?.REWARDED;
      if (!rewardedFormat) {
        resolve({
          granted: false,
          reason: 'Rewarded web ad format is unavailable in this browser environment.',
        });
        return;
      }

      const rewardedSlot = googletag.defineOutOfPageSlot(adUnitPath.trim(), rewardedFormat);
      if (!rewardedSlot) {
        resolve({
          granted: false,
          reason: 'Could not allocate a rewarded ad slot right now. Please try again shortly.',
        });
        return;
      }

      let rewardGranted = false;
      let finished = false;
      const pubads = googletag.pubads();

      const cleanup = () => {
        pubads.removeEventListener('rewardedSlotReady', onReady as (...args: never[]) => void);
        pubads.removeEventListener('rewardedSlotGranted', onGranted as (...args: never[]) => void);
        pubads.removeEventListener('rewardedSlotClosed', onClosed as (...args: never[]) => void);
        pubads.removeEventListener('slotRenderEnded', onRenderEnded as (...args: never[]) => void);
        googletag.destroySlots([rewardedSlot]);
      };

      const finishOnce = (result: RewardedAdPlaybackResult) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeoutHandle);
        cleanup();
        resolve(result);
      };

      const onReady = (event: GptRewardedSlotReadyEvent) => {
        if (event.slot !== rewardedSlot) return;
        onAdStarted?.();
        event.makeRewardedVisible();
      };

      const onGranted = (event: GptRewardedSlotGrantedEvent) => {
        if (event.slot !== rewardedSlot) return;
        rewardGranted = true;
      };

      const onClosed = (event: GptRewardedSlotClosedEvent) => {
        if (event.slot !== rewardedSlot) return;
        if (rewardGranted) {
          finishOnce({ granted: true });
        } else {
          finishOnce({
            granted: false,
            reason: 'Ad was closed before verified completion. Watch the full ad to receive rewards.',
          });
        }
      };

      const onRenderEnded = (event: GptSlotRenderEndedEvent) => {
        if (event.slot !== rewardedSlot) return;
        if (event.isEmpty) {
          finishOnce({
            granted: false,
            reason: 'No rewarded ad inventory is currently available for this ad unit (No Fill). Try again later.',
          });
        }
      };

      const timeoutHandle = setTimeout(() => {
        finishOnce({
          granted: false,
          reason: 'Ad provider timed out while requesting inventory.',
        });
      }, 25000);

      pubads.addEventListener('rewardedSlotReady', onReady);
      pubads.addEventListener('rewardedSlotGranted', onGranted);
      pubads.addEventListener('rewardedSlotClosed', onClosed);
      pubads.addEventListener('slotRenderEnded', onRenderEnded);

      rewardedSlot.addService(pubads);
      googletag.enableServices();
      googletag.display(rewardedSlot);
    });
  });
}
