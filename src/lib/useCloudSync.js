import { useEffect, useRef, useState } from 'react';
import cloud, { KEYS } from './cloud.js';

/**
 * Keeps the app's five lists in step with the database.
 *
 *  - when the owner is signed in: load from the cloud (first time: upload this browser's data)
 *  - after every change: save only the rows that changed (400 ms after the last edit)
 *  - when the tab regains focus: refresh from the cloud (if nothing is waiting to be saved)
 *  - no internet: keep working from the local copy, retry every 15 s, never overwrite newer cloud data
 */
export function useCloudSync({ enabled, onAuthLost, data, setters, normalize = {}, isDemo }) {
  const [status, setStatus] = useState('idle'); // idle | loading | saving | synced | offline | error
  const [ready, setReady] = useState(false);
  const dataRef = useRef(data);
  dataRef.current = data;
  const offlineBase = useRef(null);
  const onAuthLostRef = useRef(onAuthLost);
  onAuthLostRef.current = onAuthLost;

  useEffect(() => {
    cloud.onStatus = setStatus;
    cloud.onAuthLost = () => onAuthLostRef.current && onAuthLostRef.current();
    return () => {
      cloud.onStatus = null;
      cloud.onAuthLost = null;
    };
  }, []);

  const apply = (next) => {
    for (const key of KEYS) {
      const rows = next[key];
      setters[key](normalize[key] ? normalize[key](rows) : rows);
    }
  };

  // ---- load after sign-in -------------------------------------------------
  useEffect(() => {
    if (!enabled) {
      setReady(false);
      setStatus('idle');
      return undefined;
    }
    let dead = false;
    let timer = null;

    const attempt = () => {
      setStatus('loading');
      cloud
        .loadAll()
        .then((cl) => {
          if (dead) return;
          const cur = dataRef.current;
          const cloudHasData = cl.inventory.length || cl.customers.length || cl.salesHistory.length;
          const unionById = (a, b) => {
            const m = new Map(a.map((x) => [x.id, x]));
            b.forEach((x) => m.set(x.id, x));
            return [...m.values()];
          };
          const dirtyOffline =
            offlineBase.current !== null && offlineBase.current !== JSON.stringify(KEYS.map((k) => cur[k]));

          let mode = 'cloud';
          if (!cloudHasData) mode = 'local';
          else if (dirtyOffline) mode = 'merge';
          else if (!cloud.isLinked() && !(isDemo && isDemo(cur))) {
            mode = window.confirm(
              'This browser already has stock/customer data, and your cloud account also has data.\n\n' +
                'OK = use the CLOUD data (recommended)\nCancel = MERGE this browser\'s data into the cloud'
            )
              ? 'cloud'
              : 'merge';
          }

          cloud.commit(cl);
          if (mode === 'cloud') {
            apply({
              ...cl,
              // lists the database did not have before: keep this browser's copy and upload it
              categories: cl.categories.length ? cl.categories : cur.categories,
              stockHistory: cl.stockHistory.length ? cl.stockHistory : cur.stockHistory
            });
          } else if (mode === 'merge') {
            const merged = {};
            for (const k of KEYS) merged[k] = unionById(cl[k], cur[k]);
            merged.salesHistory.sort((x, y) => new Date(y.date) - new Date(x.date));
            merged.stockHistory.sort((x, y) => new Date(y.date) - new Date(x.date));
            apply(merged);
          }
          offlineBase.current = null;
          cloud.setLinked();
          setReady(true);
          setStatus('synced');
        })
        .catch((err) => {
          if (dead) return;
          if (offlineBase.current === null) {
            offlineBase.current = JSON.stringify(KEYS.map((k) => dataRef.current[k]));
          }
          setStatus(err && err.status ? 'error' : 'offline');
          timer = setTimeout(attempt, 15000);
        });
    };

    attempt();
    return () => {
      dead = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // ---- save changes -------------------------------------------------------
  const save = (key) => {
    useEffect(() => {
      if (!enabled || !ready) return undefined;
      const t = setTimeout(() => cloud.push(key, data[key]), 400);
      return () => clearTimeout(t);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data[key], enabled, ready]);
  };
  KEYS.forEach(save); // KEYS is a fixed list, so the hook order never changes

  // ---- refresh when the tab comes back to the front -----------------------
  useEffect(() => {
    if (!enabled || !ready) return undefined;
    let last = Date.now();
    const onBack = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 20000) return;
      const before = dataRef.current;
      if (cloud.isBusy() || cloud.hasUnsynced(before)) return;
      last = Date.now();
      cloud
        .loadAll()
        .then((cl) => {
          const now = dataRef.current;
          if (KEYS.some((k) => now[k] !== before[k]) || cloud.isBusy()) return; // user changed something meanwhile
          cloud.commit(cl);
          apply(cl);
        })
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    return () => {
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ready]);

  return { status, ready };
}
