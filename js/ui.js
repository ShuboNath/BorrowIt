import { esc, initials, money, fmtKm } from './util.js';
import { icon, stars } from './icons.js';
import { photoUrl, store } from './store.js';
import { category, itemPhotos, userRating, distanceTo, STATUS_LABEL, STATUS_TONE, displayStatus, itemDeposit } from './logic.js';

// ---------- Toasts
export function toast(msg, tone = '', onClick) {
  let box = document.querySelector('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = `toast ${tone}`;
  const ic = tone === 'red' ? 'alert' : tone === 'amber' ? 'info' : tone === 'teal' ? 'checkCircle' : 'bell';
  t.innerHTML = `${icon(ic, 18)}<span>${esc(msg)}</span>`;
  t.onclick = () => { if (onClick) onClick(); t.remove(); };
  box.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 4200);
}

// ---------- Sheets / dialogs
export function sheet(html, { onMount, onClose } = {}) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(ov);
  onMount && onMount(ov.querySelector('.sheet'), close);
  return close;
}
export function sheetHead(title) {
  return `<div class="sheet-head"><h2>${esc(title)}</h2><button class="iconbtn" data-close aria-label="Close">${icon('x', 22)}</button></div>`;
}
export function confirmDialog({ title, body, ok = 'Confirm', tone = 'primary', cancel = 'Cancel' }) {
  return new Promise((resolve) => {
    let done = false;
    sheet(`${sheetHead(title)}<p class="sub">${body}</p><div class="btn-row mt24"><button class="btn" data-close>${esc(cancel)}</button><button class="btn ${tone}" data-ok>${esc(ok)}</button></div>`, {
      onMount: (el, close) => { el.querySelector('[data-ok]').onclick = () => { done = true; close(); resolve(true); }; },
      onClose: () => { if (!done) resolve(false); },
    });
  });
}
export function lightbox(src) {
  const d = document.createElement('div'); d.className = 'lightbox';
  d.innerHTML = `<img src="${esc(src)}" alt="">`; d.onclick = () => d.remove();
  document.body.appendChild(d);
}

// ---------- Small pieces
export function avatar(u, cls = '') {
  if (!u) return `<span class="avatar ${cls}">?</span>`;
  const vb = u.id_status === 'verified' ? `<span class="vb">${icon('shieldCheck', cls.includes('lg') ? 20 : 14)}</span>` : '';
  return `<span class="avatar ${cls}">${esc(initials(u.display_name))}${vb}</span>`;
}
export function verifiedBadge(u, label = 'ID verified') {
  if (!u || u.id_status !== 'verified') return '<span class="pill gray sm">Not verified</span>';
  return `<span class="verified">${icon('shieldCheck', 15)}${label}</span>`;
}
export function ratingInline(uid) {
  const r = userRating(uid);
  if (!r.count) return '<span class="tiny muted">No reviews yet</span>';
  return `<span class="row gap4 small">${stars(r.avg, 13)}<b>${r.avg.toFixed(1)}</b><span class="muted">(${r.count})</span></span>`;
}
export function pill(text, tone = 'gray', cls = '') { return `<span class="pill ${tone} ${cls}">${text}</span>`; }
export function statusPill(b) {
  const s = displayStatus(b);
  return pill(esc(STATUS_LABEL[s] || s), STATUS_TONE[s] || 'gray', 'sm');
}
export function modePill(it) {
  if (it.mode === 'borrow') return pill(`${icon('gift', 13)}Free`, 'teal', 'sm');
  if (it.mode === 'both') return pill(`${icon('gift', 13)}Free or rent`, 'blue', 'sm');
  return pill(`${icon('dollar', 13)}Rent`, 'blue', 'sm');
}
export function priceText(it) {
  if (it.mode === 'borrow') return '<span class="price free">Free</span>';
  if (it.mode === 'both') return `<span class="price">${money(it.daily_price)}/day</span> <span class="tiny muted">or free ${it.free_days_max} day${it.free_days_max == 1 ? '' : 's'}</span>`;
  return `<span class="price">${money(it.daily_price)}/day</span>`;
}
export function itemThumb(it, cls = '', size = 40) {
  const p = it ? itemPhotos(it.id)[0] : null;
  const src = p ? photoUrl(p.path) : null;
  const ic = it ? (it.icon || (category(it.category_id) || {}).icon || 'box') : 'box';
  return `<div class="thumb ${cls}">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : icon(ic, size)}</div>`;
}
export function itemCard(it, owner) {
  const d = distanceTo(it);
  const dep = itemDeposit(it);
  return `<a class="icard" href="#/item/${it.id}">
    <div style="position:relative">${itemThumb(it, '', 46)}<span class="tag">${modePill(it)}</span>${dep ? `<span class="dep">${pill(`Deposit ${money(dep)}`, 'amber', 'sm')}</span>` : ''}</div>
    <div class="body">
      <div class="t">${esc(it.title)}</div>
      <div class="small">${priceText(it)}</div>
      <div class="row tiny muted gap6">${d != null ? `<span>${icon('map', 13)} ${fmtKm(d)}</span>` : ''}${owner && owner.id_status === 'verified' ? `<span class="verified" style="font-size:12px">${icon('shieldCheck', 13)}Verified</span>` : ''}</div>
    </div></a>`;
}
export function empty(ic, title, body, action = '') {
  return `<div class="empty"><div class="ic-wrap">${icon(ic, 32)}</div><h3>${esc(title)}</h3><p class="small">${body}</p>${action ? `<div class="mt16">${action}</div>` : ''}</div>`;
}
export function notice(tone, ic, html) { return `<div class="notice ${tone}">${icon(ic, 18)}<div>${html}</div></div>`; }
export function testLabel(text = 'Prototype: sample data only') { return `<span class="test-label">${icon('info', 14)}${esc(text)}</span>`; }

export function statusBar() {
  if (store.mode === 'local') return `<span class="pill amber">${icon('info', 14)}Demo mode, data stays on this device</span>`;
  if (store.mode === 'offline-cache' || !store.online) return `<span class="pill amber">${icon('wifiOff', 14)}Offline${store.pending ? `, ${store.pending} change${store.pending > 1 ? 's' : ''} saved, syncs later` : ', changes sync later'}</span>`;
  if (store.pending) return `<span class="pill blue">${icon('refresh', 14)}Syncing ${store.pending} change${store.pending > 1 ? 's' : ''}</span>`;
  return '';
}
