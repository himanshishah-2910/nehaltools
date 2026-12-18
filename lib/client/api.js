'use client';
export async function api(path, { method = 'GET', body, form } = {}) {
  const opts = { method, headers: {} };
  if (form) opts.body = form;
  else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
  const r = await fetch(path, opts);
  if (r.status === 401 && typeof window !== 'undefined' && !path.includes('/auth/')) { window.location.href = '/login'; }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

export const rec = {
  list: (coll, filters = {}, order) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== '') q.set('f.' + k, v);
    if (order) q.set('order', order);
    return api(`/api/records/${coll}?${q}`).then((d) => d.items);
  },
  create: (coll, data) => api(`/api/records/${coll}`, { method: 'POST', body: data }).then((d) => d.items?.[0]),
  bulk: (coll, items, opts = {}) => api(`/api/records/${coll}`, { method: 'POST', body: { items, ...opts } }),
  update: (coll, id, data) => api(`/api/records/${coll}/${id}`, { method: 'PUT', body: { data } }).then((d) => d.item),
  replace: (coll, id, data) => api(`/api/records/${coll}/${id}`, { method: 'PUT', body: { data, replace: true } }).then((d) => d.item),
  remove: (coll, id) => api(`/api/records/${coll}/${id}`, { method: 'DELETE' }),
  removeMany: (coll, ids) => api(`/api/records/${coll}`, { method: 'DELETE', body: { ids } }),
};

export async function getSettings() {
  return (await api('/api/settings')).settings;
}
export async function saveSetting(key, value) {
  return api('/api/settings', { method: 'POST', body: { key, value } });
}

// open a print page with data passed through localStorage
export function openPrint(kind, data) {
  const id = 'p' + Date.now();
  try { localStorage.setItem('print:' + id, JSON.stringify(data)); } catch {}
  window.open(`/print/${kind}?id=${id}`, '_blank');
}
