import { useCallback, useEffect, useState } from 'react';
import { MpPresencePayload } from '../multiplayer/types';

export interface OnlineStatusState {
  isOnline: boolean;
  statusLoaded: boolean;
  onlineCount: number;
  activeRooms: number;
  activeMatches: number;
  queuedPlayers: number;
  refreshStatus: () => Promise<void>;
}

export function getApiBaseUrlCandidates(): string[] {
  const candidates: string[] = [];
  const configured = (import.meta as any)?.env?.VITE_MP_SERVER_URL;
  if (typeof configured === 'string' && configured.trim()) {
    candidates.push(configured.trim().replace(/\/+$/, ''));
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('crazyfootball_mp_server_url');
      if (stored && stored.trim()) {
        candidates.push(stored.trim().replace(/\/+$/, ''));
      }
      const working = localStorage.getItem('crazyfootball_mp_working_api');
      if (working && working.trim()) {
        candidates.push(working.trim().replace(/\/+$/, ''));
      }
    } catch {
      // ignore storage access errors
    }
    // If running in a web browser on a remote host (e.g. ais-dev or ais-pre or custom domain)
    if (
      window.location.protocol.startsWith('http') &&
      window.location.host &&
      !window.location.host.startsWith('localhost')
    ) {
      candidates.push(window.location.origin.replace(/\/+$/, ''));
    }
    // Default Cloud Run backends for Capacitor/native wrapper
    candidates.push('https://ais-dev-mbzr7wmfu3bsq4sjlid4cm-290224212699.us-east1.run.app');
    candidates.push('https://ais-pre-mbzr7wmfu3bsq4sjlid4cm-290224212699.us-east1.run.app');
  }
  // Same-origin relative path fallback
  candidates.push('');
  return Array.from(new Set(candidates));
}

export function getApiBaseUrl(): string {
  const list = getApiBaseUrlCandidates();
  return list[0] ?? '';
}

export function useOnlineStatus(pollIntervalMs = 12000, enabled = true): OnlineStatusState {
  const [navigatorOnline, setNavigatorOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [presence, setPresence] = useState<MpPresencePayload>({
    connectedClients: 0,
    activeRooms: 0,
    activeMatches: 0,
    queuedPlayers: 0,
  });

  const refreshStatus = useCallback(async () => {
    const candidates = getApiBaseUrlCandidates();
    let reached = false;

    for (const base of candidates) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(`${base}/api/multiplayer/status`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = await res.json();
        const next: MpPresencePayload = {
          connectedClients: Number(data.connectedClients) || 0,
          activeRooms: Number(data.activeRooms) || 0,
          activeMatches: Number(data.activeMatches) || 0,
          queuedPlayers: Number(data.queuedPlayers) || 0,
        };
        setPresence(prev => {
          if (
            prev.connectedClients === next.connectedClients &&
            prev.activeRooms === next.activeRooms &&
            prev.activeMatches === next.activeMatches &&
            prev.queuedPlayers === next.queuedPlayers
          ) {
            return prev;
          }
          return next;
        });
        setNavigatorOnline(true);
        setStatusLoaded(true);
        reached = true;
        try {
          if (base) localStorage.setItem('crazyfootball_mp_working_api', base);
        } catch {
          // ignore
        }
        break;
      } catch {
        // try next candidate
      }
    }

    if (!reached && typeof navigator !== 'undefined' && !navigator.onLine) {
      setNavigatorOnline(false);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setNavigatorOnline(true);
      void refreshStatus();
    };
    const handleOffline = () => {
      setNavigatorOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (enabled) {
      void refreshStatus();
    }

    if (!enabled) {
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator === 'undefined' || navigator.onLine) {
        void refreshStatus();
      }
    }, pollIntervalMs);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(timer);
    };
  }, [enabled, pollIntervalMs, refreshStatus]);

  return {
    isOnline: navigatorOnline,
    statusLoaded,
    onlineCount: presence.connectedClients,
    activeRooms: presence.activeRooms,
    activeMatches: presence.activeMatches,
    queuedPlayers: presence.queuedPlayers,
    refreshStatus,
  };
}
