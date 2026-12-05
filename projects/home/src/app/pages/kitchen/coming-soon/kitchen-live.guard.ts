import { PartialMatchRouteSnapshot } from '@angular/router';
import { type AppEnvironment, getAppBaseUrl, getAppEnvironment } from '@dm/library';

// January 6, 2027 10:00:00 AM Panama time (UTC-5) -> 15:00:00 UTC
export const KITCHEN_RELEASE_TIMESTAMP = new Date('2027-01-06T10:00:00-05:00').getTime();

export interface TimeSyncState {
  initialServerTime: number;
  initialPerfTime: number;
  synchronized: boolean;
  environment?: AppEnvironment;
  allowedIp?: boolean;
}

export interface CountdownBreakdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  isReleased: boolean;
}

function parseAppEnvironment(value: string | null): AppEnvironment | undefined {
  if (value === 'local' || value === 'preview' || value === 'live') {
    return value;
  }
  return undefined;
}

export async function syncServerTime(fetchFn: typeof fetch = fetch): Promise<TimeSyncState> {
  const perfNow = typeof performance !== 'undefined' ? performance.now() : 0;
  const configUrl = typeof window === 'undefined' ? `${getAppBaseUrl()}/config` : '/config';
  try {
    const res = await fetchFn(configUrl, { method: 'HEAD' });
    const environment = parseAppEnvironment(res.headers.get('x-app-environment'));
    const allowedIp = res.headers.get('x-kitchen-allowed-ip') === 'true';
    const serverDateHeader = res.headers.get('date');
    if (serverDateHeader) {
      const serverTime = new Date(serverDateHeader).getTime();
      if (!Number.isNaN(serverTime)) {
        return {
          initialServerTime: serverTime,
          initialPerfTime: perfNow,
          synchronized: true,
          environment,
          allowedIp,
        };
      }
    }
    return {
      initialServerTime: Date.now(),
      initialPerfTime: perfNow,
      synchronized: false,
      environment,
      allowedIp,
    };
  } catch {
    // Network or server error - gracefully fallback to local time with unverified state
  }

  return {
    initialServerTime: Date.now(),
    initialPerfTime: perfNow,
    synchronized: false,
  };
}

export function getAuthoritativeTime(state: TimeSyncState): number {
  if (typeof performance === 'undefined') {
    return Date.now();
  }
  const elapsed = performance.now() - state.initialPerfTime;
  return state.initialServerTime + elapsed;
}

export function calculateCountdown(
  nowMs: number,
  targetMs = KITCHEN_RELEASE_TIMESTAMP,
): CountdownBreakdown {
  const totalMs = Math.max(0, targetMs - nowMs);
  const isReleased = totalMs <= 0;
  const days = Math.floor(totalMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((totalMs / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((totalMs / (1000 * 60)) % 60);
  const seconds = Math.floor((totalMs / 1000) % 60);

  return {
    days,
    hours,
    minutes,
    seconds,
    totalMs,
    isReleased,
  };
}

export async function isKitchenReleased(fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const state = await syncServerTime(fetchFn);
    if (!state.synchronized) {
      return false;
    }
    return getAuthoritativeTime(state) >= KITCHEN_RELEASE_TIMESTAMP;
  } catch {
    return false;
  }
}

function isForcedComingSoon(currentSnapshot?: PartialMatchRouteSnapshot): boolean {
  if (currentSnapshot?.queryParamMap) {
    return currentSnapshot.queryParamMap.get('allgood') === 'false';
  }
  if (typeof window !== 'undefined') {
    return new URLSearchParams(window.location.search).get('allgood') === 'false';
  }
  return false;
}

export async function isLive(
  fetchFn: typeof fetch = fetch,
  currentSnapshot?: PartialMatchRouteSnapshot,
): Promise<boolean> {
  if (typeof window === 'undefined') {
    if (getAppEnvironment() !== 'live') {
      return !isForcedComingSoon(currentSnapshot);
    }
    return isKitchenReleased(fetchFn);
  }

  const state = await syncServerTime(fetchFn);
  if (state.environment === 'local' || state.environment === 'preview') {
    return !isForcedComingSoon(currentSnapshot);
  }

  // Check 1: Release time
  if (state.synchronized && getAuthoritativeTime(state) >= KITCHEN_RELEASE_TIMESTAMP) {
    return true;
  }

  // Check 2: Allowed IP (verified server-side via /config)
  if (!state.allowedIp) {
    return false;
  }

  // Check 3: Query reads exactly allgood=true
  return window.location.search === '?allgood=true';
}
