import { useCallback, useEffect, useRef, useState } from 'react';
import cloud, { KEYS } from './cloud.js';

const POLL_MS = 30000; // pick up changes made on other devices

/**
 * Supabase is the ONLY source of truth for the shop data.
 *
 *  - Nothing is read from, or kept in, the browser: after login every list is read from the database.
 *  - Edits are written to the database (only the rows that changed), then the screen is re-read from it.
 *  - Every 30 s and whenever the tab comes back to the front, the lists are re-read (if nothing is waiting
 *    to be saved), so a delete/add on one device shows up on the others.
 *  - A row that was deleted on another device is never brought back by a stale screen.
 *
 * phase:  'idle' (signed out) | 'loading' (first read) | 'ready' | 'error' (first read failed)
 * status: 'idle' | 'loading' | 'saving' | 'synced' | 'offline' | 'error'   (for the small status pill)
 */
export function useCloudSync({ enabled, onAuthLost, data, setters, normalize = {} }) {
  const [phase, setPhase] = useState('idle');
  const [status, setStatus] = useState('idle');
  const [loadError, setLoadError] = useState('');
  const dataRef = useRef(data);
  dataRef.current = data;
  const onAuthLostRef = useRef(onAuthLost);
  onAuthLostRef.current = onAuthLost;
  const ready = phase === 'ready';

  const apply = useCallback(
    (next, keys = KEYS) => {
      for (const key of keys) {
        if (!next[key]) continue;
        setters[key](normalize[key] ? normalize[key](next[key]) : next[key]);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    cloud.onStatus = setStatus;
    cloud.onAuthLost = () => onAuthLostRef.current && onAuthLostRef.current();
    return () => {
      cloud.onStatus = null;
      cloud.onAuthLost = null;
      cloud.onSettled = null;
    };
  }, []);

  // ---- first read after sign-in (no fallback data, ever) ------------------------------------
  const firstLoad = useCallback(() => {
    setPhase('loading');
    setStatus('loading');
    setLoadError('');
    return cloud
      .loadAll()
      .then((cl) => {
        cloud.commit(cl);
        apply(cl);
        setPhase('ready');
        setStatus('synced');
      })
      .catch((err) => {
        setLoadError(
          err && err.status
            ? 'The database refused the request (' + err.message + ').'
            : 'Cannot reach the database. Check your internet connection.'
        );
        setPhase('error');
        setStatus(err && err.status ? 'error' : 'offline');
      });
  }, [apply]);

  useEffect(() => {
    if (!enabled) {
      setPhase('idle');
      setStatus('idle');
      return undefined;
    }
    firstLoad();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // ---- write changes (400 ms after the last edit) ------------------------------------------
  const save = (key) => {
    useEffect(() => {
      if (!enabled || !ready) return undefined;
      const t = setTimeout(() => cloud.push(key, data[key]), 400);
      return () => clearTimeout(t);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data[key], enabled, ready]);
  };
  KEYS.forEach(save); // KEYS is a fixed list, so the hook order never changes

  // ---- re-read from the database -----------------------------------------------------------
  // Only applies the result if the user did not change anything while we were reading.
  const refresh = useCallback(
    (keys = KEYS) => {
      const before = dataRef.current;
      if (cloud.isBusy() || cloud.hasUnsynced(before)) return Promise.resolve(false);
      return cloud
        .loadAll(keys)
        .then((cl) => {
          const now = dataRef.current;
          if (keys.some((k) => now[k] !== before[k]) || cloud.isBusy()) return false;
          cloud.commit(cl);
          apply(cl, keys);
          return true;
        })
        .catch(() => false);
    },
    [apply]
  );

  // after a save: confirm against the database (and repair the screen if another device deleted the row)
  useEffect(() => {
    if (!enabled || !ready) return undefined;
    cloud.onSettled = (keys) => {
      setTimeout(() => refresh(keys), 300);
    };
    return () => {
      cloud.onSettled = null;
    };
  }, [enabled, ready, refresh]);

  // other devices: poll + refresh when the tab returns
  useEffect(() => {
    if (!enabled || !ready) return undefined;
    let last = Date.now();
    const tick = (force) => {
      if (document.visibilityState !== 'visible') return;
      if (!force && Date.now() - last < POLL_MS - 1000) return;
      last = Date.now();
      refresh();
    };
    const timer = setInterval(() => tick(false), POLL_MS);
    const onBack = () => tick(Date.now() - last > 5000);
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    window.addEventListener('online', onBack);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
      window.removeEventListener('online', onBack);
    };
  }, [enabled, ready, refresh]);

  return { phase, ready, status, loadError, retry: firstLoad, refresh };
}
