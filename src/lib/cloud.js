// Supabase sync engine for Om Agarbatti CRM (no extra libraries: plain fetch).
//
//  - login/logout with Supabase Auth (username "om" -> om@omagarbatti.app)
//  - loadAll(): read the 5 lists from the database
//  - push(key, rows): save only what changed (diff against the last known copy)
//  - works with Row Level Security: every row belongs to the signed-in user
//
// The database is the ONLY source of truth. Nothing here (or anywhere in the app) keeps a
// private copy of the shop data in the browser: after login the lists are read from Supabase,
// edits are written back, and the screen is re-read from Supabase to confirm.
import { SUPABASE_URL, SUPABASE_KEY, LOGIN_EMAIL_DOMAIN } from './config.js';

const SESSION_KEY = 'om_crm_sb_session';
const RETRY_MS = 15000;

const num = (v) => Number(v) || 0;
const int = (v) => Math.trunc(Number(v) || 0);
const iso = (d) => {
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? new Date().toISOString() : t.toISOString();
};

// App state key -> database table + row converters
export const TABLES = {
  categories: {
    table: 'categories',
    order: 'created_at.asc,id.asc',
    toRow: (o) => ({ id: o.id, name: o.name || '', color: o.color || '#64748b' }),
    fromRow: (r) => ({ id: r.id, name: r.name, color: r.color })
  },
  inventory: {
    table: 'products',
    order: 'created_at.asc,id.asc',
    toRow: (o) => ({
      id: o.id,
      barcode: o.barcode || '',
      name: o.name || '',
      category_id: o.categoryId || '',
      tags: o.tags || '',
      price: num(o.price),
      cost: num(o.cost),
      godown_stock: int(o.godownStock),
      shop_stock: int(o.shopStock)
    }),
    fromRow: (r) => ({
      id: r.id,
      barcode: r.barcode,
      name: r.name,
      categoryId: r.category_id || '',
      tags: r.tags,
      price: num(r.price),
      cost: num(r.cost),
      godownStock: int(r.godown_stock),
      shopStock: int(r.shop_stock)
    })
  },
  customers: {
    table: 'customers',
    order: 'created_at.asc,id.asc',
    toRow: (o) => ({ id: o.id, name: o.name || '', phone: o.phone || '', tags: o.tags || '' }),
    fromRow: (r) => ({ id: r.id, name: r.name, phone: r.phone, tags: r.tags })
  },
  salesHistory: {
    table: 'sales',
    order: 'date.desc,id.desc',
    toRow: (o) => ({
      id: o.id,
      date: iso(o.date),
      customer: o.customer || null,
      items: o.items || [],
      total: num(o.total),
      profit: num(o.profit)
    }),
    fromRow: (r) => ({
      id: r.id,
      date: r.date,
      customer: r.customer,
      items: r.items,
      total: num(r.total),
      profit: num(r.profit)
    })
  },
  stockHistory: {
    table: 'stock_history',
    order: 'date.desc,id.desc',
    toRow: (o) => ({
      id: o.id,
      date: iso(o.date),
      product_id: o.productId || '',
      product_name: o.productName || '',
      type: o.type || '',
      qty_change: String(o.qtyChange ?? ''),
      godown_after: int(o.godownAfter),
      shop_after: int(o.shopAfter),
      note: o.note || ''
    }),
    fromRow: (r) => ({
      id: r.id,
      date: r.date,
      productId: r.product_id,
      productName: r.product_name,
      type: r.type,
      qtyChange: r.qty_change,
      godownAfter: r.godown_after,
      shopAfter: r.shop_after,
      note: r.note
    })
  }
};
export const KEYS = Object.keys(TABLES);

const api = { onAuthLost: null, onStatus: null, onSettled: null };
let session = null;
try {
  session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
} catch {
  session = null;
}

const saveSession = (s) => {
  session = s;
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable */
  }
};
const setStatus = (s) => api.onStatus && api.onStatus(s);
const httpError = (message, status) => Object.assign(new Error(message), { status });

async function authCall(path, body) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw httpError(json.error_description || json.msg || json.message || 'Request failed', res.status);
  return json;
}

const toSession = (j) => ({
  access_token: j.access_token,
  refresh_token: j.refresh_token,
  expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
  user_id: (j.user && j.user.id) || (session && session.user_id)
});

let refreshing = null;
function refresh() {
  if (!session) return Promise.reject(httpError('Signed out', 401));
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      saveSession(toSession(await authCall('token?grant_type=refresh_token', { refresh_token: session.refresh_token })));
    } catch (e) {
      if (e.status && e.status >= 400 && e.status < 500) {
        saveSession(null);
        api.onAuthLost && api.onAuthLost();
      }
      throw e;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function login(username, password) {
  const name = String(username || '').trim().toLowerCase();
  const email = name.includes('@') ? name : name + LOGIN_EMAIL_DOMAIN;
  try {
    saveSession(toSession(await authCall('token?grant_type=password', { email, password })));
  } catch (e) {
    if (e.status === 400 || e.status === 401 || e.status === 422) {
      throw new Error('Invalid username or password. Please verify your credentials.');
    }
    throw new Error('Cannot reach the server. Check your internet connection and try again.');
  }
}

async function request(method, path, opts = {}) {
  if (!session) throw httpError('Signed out', 401);
  if (session.expires_at - 60 < Date.now() / 1000) await refresh();
  const go = () =>
    fetch(SUPABASE_URL + path, {
      method,
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + session.access_token,
        'Content-Type': 'application/json',
        ...(opts.headers || {})
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
    });
  let res = await go();
  if (res.status === 401) {
    await refresh();
    res = await go();
  }
  if (!res.ok) {
    let msg = '';
    try {
      msg = (await res.json()).message;
    } catch {
      /* no body */
    }
    throw httpError(msg || 'Server error ' + res.status, res.status);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function selectAll(table, order) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = await request('GET', `/rest/v1/${table}?select=*&order=${order}`, {
      headers: { 'Range-Unit': 'items', Range: `${from}-${from + 999}` }
    });
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

// What we believe the database currently holds (id -> JSON of the row)
let snapshot = Object.fromEntries(KEYS.map((k) => [k, new Map()]));

async function loadAll(keys = KEYS) {
  const data = {};
  const snap = {};
  for (const key of keys) {
    const def = TABLES[key];
    const rows = await selectAll(def.table, def.order);
    data[key] = rows.map(def.fromRow);
    snap[key] = new Map(data[key].map((o) => [o.id, JSON.stringify(def.toRow(o))]));
  }
  Object.defineProperty(data, '__snap', { value: snap, enumerable: false });
  return data;
}
const commit = (data) => {
  if (data && data.__snap) snapshot = { ...snapshot, ...data.__snap };
};

function diff(key, rows) {
  const def = TABLES[key];
  const known = snapshot[key] || (snapshot[key] = new Map());
  const seen = new Set();
  const upserts = [];
  for (const o of rows) {
    const row = def.toRow(o);
    const json = JSON.stringify(row);
    seen.add(o.id);
    if (known.get(o.id) !== json) upserts.push([row, json]);
  }
  const removed = [...known.keys()].filter((id) => !seen.has(id));
  return { upserts, removed };
}

const hasUnsynced = (state) =>
  KEYS.some((k) => {
    const d = diff(k, state[k] || []);
    return d.upserts.length || d.removed.length;
  });

async function pushTable(key, rows) {
  const def = TABLES[key];
  const { upserts, removed } = diff(key, rows);
  const known = snapshot[key];
  let conflicts = 0;

  const inserts = upserts.filter(([row]) => !known.has(row.id));
  const updates = upserts.filter(([row]) => known.has(row.id));

  // 1) brand-new rows
  for (let i = 0; i < inserts.length; i += 200) {
    const part = inserts.slice(i, i + 200);
    await request('POST', `/rest/v1/${def.table}?on_conflict=user_id,id`, {
      body: part.map(([row]) => ({ user_id: session.user_id, ...row })),
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }
    });
    part.forEach(([row, json]) => known.set(row.id, json));
  }

  // 2) changed rows: UPDATE only. If the row was deleted on another device, the update matches
  //    nothing and the row is NOT brought back; the screen is refreshed from the database instead.
  for (let i = 0; i < updates.length; i += 6) {
    const batch = updates.slice(i, i + 6);
    await Promise.all(
      batch.map(async ([row, json]) => {
        const { id, ...fields } = row;
        const done = await request('PATCH', `/rest/v1/${def.table}?id=eq.${encodeURIComponent(id)}`, {
          body: fields,
          headers: { Prefer: 'return=representation' }
        });
        if (Array.isArray(done) && done.length === 0) {
          known.delete(id);
          conflicts++;
        } else {
          known.set(id, json);
        }
      })
    );
  }

  // 3) rows the user deleted
  for (let i = 0; i < removed.length; i += 100) {
    const ids = removed.slice(i, i + 100);
    const list = '(' + ids.map((x) => '"' + String(x).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"').join(',') + ')';
    await request('DELETE', `/rest/v1/${def.table}?id=in.${encodeURIComponent(list)}`);
    ids.forEach((x) => known.delete(x));
  }
  return conflicts;
}

const latest = {};
const running = {};
const failed = {};
let busy = 0;
let retryTimer = null;
const touched = new Set();
let conflictSeen = false;
const anyFailed = () => Object.values(failed).some(Boolean);

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    for (const key of KEYS) {
      if (failed[key] || latest[key]) {
        const rows = latest[key] || failed[key];
        failed[key] = null;
        push(key, rows);
      }
    }
  }, RETRY_MS);
}

async function push(key, rows) {
  if (!session) return;
  latest[key] = rows;
  if (running[key]) return;
  running[key] = true;
  try {
    while (latest[key]) {
      const r = latest[key];
      latest[key] = null;
      busy++;
      setStatus('saving');
      try {
        const conflicts = await pushTable(key, r);
        if (conflicts) conflictSeen = true;
        touched.add(key);
        failed[key] = null;
      } catch (e) {
        failed[key] = r;
        setStatus(e && e.status ? 'error' : 'offline');
        scheduleRetry();
      } finally {
        busy--;
      }
      if (failed[key]) break;
    }
  } finally {
    running[key] = false;
  }
  if (!busy && !anyFailed()) {
    setStatus('synced');
    if (touched.size && api.onSettled) {
      const keys = [...touched];
      const conflict = conflictSeen;
      touched.clear();
      conflictSeen = false;
      api.onSettled(keys, conflict); // the app re-reads these lists from the database
    }
  }
}

const isBusy = () => busy > 0 || Object.values(running).some(Boolean) || anyFailed();

function reset() {
  snapshot = Object.fromEntries(KEYS.map((k) => [k, new Map()]));
  for (const k of KEYS) {
    latest[k] = null;
    failed[k] = null;
    running[k] = false;
  }
  busy = 0;
  touched.clear();
  conflictSeen = false;
  clearTimeout(retryTimer);
  retryTimer = null;
}
reset();

const checkPin = async (pin) =>
  (await request('POST', '/rest/v1/rpc/verify_dashboard_pin', { body: { p: pin } })) === true;

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (isBusy()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

export default Object.assign(api, {
  hasSession: () => !!session,
  login,
  logout() {
    saveSession(null);
    reset();
  },
  loadAll,
  commit,
  push,
  isBusy,
  hasUnsynced,
  checkPin
});
