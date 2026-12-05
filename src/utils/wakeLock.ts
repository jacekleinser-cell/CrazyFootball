/**
 * Screen Wake Lock Manager for CRAZYFOOTBALL
 * Keeps mobile and desktop screens awake during live gameplay and franchise management.
 */

let wakeLockSentinel: any = null;
let isRequested = false;

export async function requestScreenWakeLock(): Promise<boolean> {
  if (typeof window === 'undefined' || !('wakeLock' in navigator)) {
    return false;
  }
  isRequested = true;
  try {
    if (!wakeLockSentinel || wakeLockSentinel.released) {
      wakeLockSentinel = await (navigator as any).wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    }
    return true;
  } catch {
    return false;
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  isRequested = false;
  try {
    if (wakeLockSentinel && !wakeLockSentinel.released) {
      await wakeLockSentinel.release();
    }
  } catch {
    // ignore
  } finally {
    wakeLockSentinel = null;
  }
}

// Automatically re-acquire wake lock when the page returns to visible
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isRequested) {
      requestScreenWakeLock().catch(() => {});
    }
  });
}
