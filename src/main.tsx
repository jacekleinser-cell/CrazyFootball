import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { audio } from './utils/audio';
import { requestScreenWakeLock } from './utils/wakeLock';
import { registerServiceWorkerAndNotifications } from './utils/notifications';

// Prevent unwanted double-tap zoom, pinch zoom, and zoom-in on mobile app resume
if (typeof document !== 'undefined') {
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });

  const resetViewportZoom = () => {
    window.scrollTo(0, 0);
    document.body.scrollTop = 0;
    document.documentElement.scrollTop = 0;
    const meta = document.querySelector('meta[name="viewport"]');
    if (meta) {
      meta.setAttribute(
        'content',
        'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, shrink-to-fit=no, viewport-fit=cover'
      );
    }
  };

  const handleInteractionWake = () => {
    audio.ensureMediaSessionBound();
    void requestScreenWakeLock();
  };

  registerServiceWorkerAndNotifications();
  void requestScreenWakeLock();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      resetViewportZoom();
      void requestScreenWakeLock();
    }
  });
  window.addEventListener('pageshow', resetViewportZoom);
  window.addEventListener('focus', resetViewportZoom);
  window.addEventListener('pointerdown', handleInteractionWake, { passive: true });
  window.addEventListener('keydown', handleInteractionWake, { passive: true });
}

createRoot(document.getElementById('root')!).render(<App />);
