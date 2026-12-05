/**
 * CRAZYFOOTBALL Offline Re-engagement Notification System
 * Alerts users every 3 days to return and continue their franchise dynasty.
 */

const NOTIFICATION_LS_KEY = 'crazyfootball_last_notification_ts';
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      scheduleThreeDayReminder(true);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  return Notification.permission;
}

export async function scheduleThreeDayReminder(immediateWelcome = false): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const now = Date.now();
  const lastTs = parseInt(localStorage.getItem(NOTIFICATION_LS_KEY) || '0', 10);

  if (immediateWelcome && (!lastTs || now - lastTs >= THREE_DAYS_MS)) {
    showCrazyFootballNotification(
      '🏈 CRAZYFOOTBALL: Gameday Ready!',
      'Your team is waiting in the locker room. Advance your franchise and lead your squad to the Super Bowl!'
    );
    localStorage.setItem(NOTIFICATION_LS_KEY, String(now));
    return;
  }

  // Check if 3 days have passed since last reminder
  if (now - lastTs >= THREE_DAYS_MS) {
    showCrazyFootballNotification(
      '🏈 CRAZYFOOTBALL: Time to Play!',
      'It’s been 3 days! New weekly matchups and roster challenges are ready. Will your team stay on top?'
    );
    localStorage.setItem(NOTIFICATION_LS_KEY, String(now));
  }
}

export async function showCrazyFootballNotification(title: string, body: string): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        reg.showNotification(title, {
          body,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: 'crazyfootball-reengagement',
          data: { url: '/' }
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: '/icon-192.png'
    });
  } catch {
    // ignore
  }
}

export function registerServiceWorkerAndNotifications(): void {
  if (typeof window === 'undefined') return;
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then(() => {
          if (Notification.permission === 'granted') {
            scheduleThreeDayReminder(false);
          }
        })
        .catch(() => {});
    });
  }
}
