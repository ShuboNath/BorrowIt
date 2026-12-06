import { boot, bootLocal, onChange, store, me, setUser } from './store.js';
import { esc, debounce } from './util.js';
import { icon } from './icons.js';
import { toast, statusBar, avatar } from './ui.js';
import { unreadMessages, unreadNotifications, myBookings, needsAction } from './logic.js';
import { reconcile } from './actions.js';
import { go, setRenderer } from './nav.js';
import './install.js';

import * as auth from './screens/auth.js';
import * as verify from './screens/verify.js';
import * as home from './screens/home.js';
import * as itemScreen from './screens/item.js';
import * as request from './screens/request.js';
import * as bookings from './screens/bookings.js';
import * as bookingScreen from './screens/booking.js';
import * as handover from './screens/handover.js';
import * as lend from './screens/lend.js';
import * as listingForm from './screens/listing-form.js';
import * as messages from './screens/messages.js';
import * as profile from './screens/profile.js';
import * as misc from './screens/misc.js';
import * as support from './screens/support.js';

const ROUTES = [
  ['/login', auth.login], ['/signup', auth.signup],
  ['/verify', verify.screen],
  ['/', home.screen], ['/search', home.screen],
  ['/item/:id', itemScreen.screen], ['/request/:id', request.screen], ['/user/:id', profile.publicProfile],
  ['/bookings', bookings.screen], ['/booking/:id', bookingScreen.screen],
  ['/handover/:id/:phase', handover.screen],
  ['/dispute/:id', misc.disputeForm], ['/review/:id', misc.reviewForm],
  ['/lend', lend.screen], ['/lend/new', listingForm.screen], ['/lend/edit/:id', listingForm.screen],
  ['/messages', messages.inbox], ['/chat/:itemId/:otherId', messages.thread],
  ['/notifications', misc.notifications],
  ['/profile', profile.screen], ['/profile/edit', profile.edit], ['/payments', profile.payments], ['/transactions', profile.transactions],
  ['/privacy', profile.privacy], ['/blocked', profile.blocked],
  ['/support', support.list], ['/support/reports', support.reports], ['/support/:id', support.detail],
];

function match(path) {
  for (const [pattern, screen] of ROUTES) {
    const pp = pattern.split('/').filter(Boolean), ap = path.split('/').filter(Boolean);
    if (pp.length !== ap.length) continue;
    const params = {}; let ok = true;
    pp.forEach((p, i) => { if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(ap[i]); else if (p !== ap[i]) ok = false; });
    if (ok) return { screen, params };
  }
  return null;
}

window.__navCount = 0;

function currentRoute() {
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

let current = null;
const root = () => document.getElementById('app');

function shell(screen, content, title) {
  const u = me();
  const isSupport = u && u.role === 'support';
  const tab = screen.tab;
  const unreadM = unreadMessages(), unreadN = unreadNotifications();
  const actionCount = myBookings().filter((b) => needsAction(b)).length;
  const navItems = isSupport
    ? [['support', '#/support', 'scale', 'Disputes', 0], ['reports', '#/support/reports', 'flag', 'Reports', 0], ['notifications', '#/notifications', 'bell', 'Notifications', unreadN], ['profile', '#/profile', 'user', 'Profile', 0]]
    : [['search', '#/', 'search', 'Search', 0], ['bookings', '#/bookings', 'calendar', 'Bookings', actionCount], ['lend', '#/lend', 'plusCircle', 'Lend', 0], ['messages', '#/messages', 'chat', 'Messages', unreadM], ['profile', '#/profile', 'user', 'Profile', 0]];
  const mobileNav = isSupport ? navItems : navItems.filter((n) => n[0] !== 'messages');
  const backBtn = screen.back ? `<button class="iconbtn" data-back="${esc(typeof screen.back === 'string' ? screen.back : '#/')}" aria-label="Back">${icon('back', 24)}</button>` : '';
  const topTitle = screen.back ? `<div class="title">${esc(title || '')}</div>` : `<div class="brand"><img src="assets/logo-mark.png" alt=""><span>Borrow<b>It</b></span></div>`;
  return `<div class="shell">
    <aside class="sidebar">
      <a class="logo" href="#/"><img src="assets/logo-mark.png" alt=""><span>Borrow<b>It</b></span></a>
      ${isSupport ? '<div class="pill amber" style="margin:0 8px 12px">Support console</div>' : `<a class="btn primary cta" href="#/lend/new">${icon('plus', 18)}List an item</a>`}
      <nav>${navItems.map(([k, href, ic, label, n]) => `<a href="${href}" class="${tab === k ? 'on' : ''}">${icon(ic, 20)}${label}${n ? `<span class="count">${n}</span>` : ''}</a>`).join('')}
        ${isSupport ? '' : `<a href="#/notifications" class="${tab === 'notifications' ? 'on' : ''}">${icon('bell', 20)}Notifications${unreadN ? `<span class="count">${unreadN}</span>` : ''}</a>`}</nav>
      ${u ? `<a class="me" href="#/profile">${avatar(u, 'sm')}<div class="grow"><div class="semi small ellipsis">${esc(u.display_name)}</div><div class="tiny muted">@${esc(u.username)}</div></div></a>` : ''}
    </aside>
    <header class="topbar">${backBtn}${topTitle}
      ${isSupport ? '' : `<a class="iconbtn" href="#/messages" aria-label="Messages">${icon('chat', 22)}${unreadM ? `<span class="dot">${unreadM}</span>` : ''}</a>`}
      <a class="iconbtn" href="#/notifications" aria-label="Notifications">${icon('bell', 22)}${unreadN ? `<span class="dot">${unreadN}</span>` : ''}</a>
    </header>
    <main class="main" id="main">${statusBar() ? `<div class="statusbar">${statusBar()}</div>` : ''}${screen.back ? `<div class="desk-head desktop-block"><button class="btn ghost sm" data-back="${esc(typeof screen.back === 'string' ? screen.back : '#/')}">${icon('back', 18)}Back</button><span class="semi muted ellipsis">${esc(title || '')}</span></div>` : ''}${content}</main>
    <nav class="bottomnav">${mobileNav.map(([k, href, ic, label, n]) => `<a href="${href}" class="${tab === k ? 'on' : ''}">${icon(ic, 23)}<span>${label}</span>${n ? `<span class="dot">${n}</span>` : ''}</a>`).join('')}</nav>
  </div>`;
}

// Keep what the user typed when the screen re-renders after a live update.
function snapshotInputs(el) {
  const s = {};
  el.querySelectorAll('input[id], textarea[id], select[id]').forEach((i) => {
    if (i.type === 'file') return;
    s[i.id] = i.type === 'checkbox' || i.type === 'radio' ? { checked: i.checked } : { value: i.value };
  });
  const a = document.activeElement;
  return { s, focus: a && a.id ? { id: a.id, start: a.selectionStart, end: a.selectionEnd } : null };
}
function restoreInputs(el, snap) {
  Object.entries(snap.s).forEach(([id, v]) => {
    const i = el.querySelector('#' + CSS.escape(id)); if (!i || i.dataset.keep === 'false') return;
    if ('checked' in v) i.checked = v.checked; else if (i.value !== v.value) i.value = v.value;
  });
  if (snap.focus) {
    const i = el.querySelector('#' + CSS.escape(snap.focus.id));
    if (i) { i.focus({ preventScroll: true }); try { if (snap.focus.start != null) i.setSelectionRange(snap.focus.start, snap.focus.end); } catch { /* ignore */ } }
  }
}

export function render(fresh = false) {
  const { path, query } = currentRoute();
  let m = match(path);
  const u = me();
  if (!u && !(m && m.screen.public)) { if (path !== '/login') { history.replaceState(null, '', '#/login'); } m = match('/login'); }
  if (u && m && m.screen.public) { history.replaceState(null, '', u.role === 'support' ? '#/support' : '#/'); m = match(u.role === 'support' ? '/support' : '/'); }
  if (u && u.role === 'support' && path === '/') { history.replaceState(null, '', '#/support'); m = match('/support'); }
  if (!m) m = match('/');
  const { screen, params } = m;
  params.query = query;
  const el = root();
  const sameScreen = current && current.screen === screen && JSON.stringify(current.params) === JSON.stringify(params);
  const snap = sameScreen && !fresh ? snapshotInputs(el) : null;
  const scrollY = window.scrollY;
  const mainScroll = sameScreen ? scrollY : 0;
  let out;
  try { out = screen.render(params); } catch (e) { console.error(e); out = { html: `<div class="page"><div class="notice red">${icon('alert', 18)}<div>Something went wrong showing this screen. ${esc(e.message)}</div></div></div>`, title: 'Error' }; }
  if (out && out.redirect) { go(out.redirect, { replace: true }); return; }
  const html = typeof out === 'string' ? out : out.html;
  const title = (out && out.title) || screen.title || 'BorrowIt';
  document.title = `${title === 'BorrowIt' ? '' : title + ' | '}BorrowIt`;
  el.innerHTML = screen.bare ? html : shell(screen, html, title);
  if (snap) restoreInputs(el, snap);
  try { screen.bind && screen.bind(el, params, { fresh: !sameScreen || fresh }); } catch (e) { console.error(e); }
  if (sameScreen) window.scrollTo(0, mainScroll); else if (!fresh || !sameScreen) window.scrollTo(0, 0);
  current = { screen, params };
}

// Global click handling for back buttons
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-back]');
  if (b) { e.preventDefault(); if (window.__navCount > 1) history.back(); else go(b.dataset.back); }
});

const rerender = debounce(() => {
  if (current && current.screen.live === false) return;
  // do not re-render while a sheet is open, it would close nothing but may reset state below it
  render(false);
}, 80);

const seenToasts = new Set();
function onStoreChange(info) {
  if (info.syncError) { toast(`A change could not be saved: ${info.syncError.message}`, 'red'); }
  if (info.remote && info.type === 'INSERT' && info.table === 'notifications' && info.row && info.row.user_id === store.userId && !seenToasts.has(info.row.id)) {
    seenToasts.add(info.row.id);
    const link = info.row.link; toast(info.row.text, 'teal', () => link && go(link));
  }
  if (info.remote && info.type === 'INSERT' && info.table === 'messages' && info.row && info.row.from_id !== store.userId && (info.row.owner_id === store.userId || info.row.other_id === store.userId)) {
    const { path } = currentRoute();
    if (!path.startsWith('/chat/')) {
      const from = store.byId.users.get(info.row.from_id);
      const otherId = info.row.owner_id === store.userId ? info.row.other_id : store.userId;
      toast(`${from ? from.display_name : 'New message'}: ${info.row.body}`, '', () => go(`#/chat/${info.row.item_id}/${otherId}`));
    }
  }
  if (info.session) { render(true); return; }
  rerender();
  if (info.remote || info.refresh) doReconcile();
}
const doReconcile = debounce(() => { reconcile().catch((e) => console.warn('reconcile', e)); }, 400);

function hideSplash() {
  const s = document.getElementById('splash');
  if (s) { s.classList.add('out'); setTimeout(() => s.remove(), 400); }
}
function splashMsg(t) { const m = document.querySelector('#splash .msg'); if (m) m.textContent = t; }

function bootError(res) {
  hideSplash();
  const schema = res.reason === 'schema';
  root().innerHTML = `<div class="auth"><div class="box"><img class="logo" src="assets/logo-full.png" alt="BorrowIt"><div class="card">
    <h2>${schema ? 'The database is not set up yet' : 'Can\'t reach BorrowIt'}</h2>
    <p class="sub mt8">${schema ? 'Run sql/schema.sql in the Supabase SQL Editor, then reload this page.' : 'Check your internet connection and try again. You can also open the demo mode, which keeps all data on this device.'}</p>
    <p class="tiny muted mt8">${esc(res.error && res.error.message || '')}</p>
    <div class="col mt16"><button class="btn primary" id="retry">${icon('refresh', 18)}Try again</button><button class="btn" id="demo">Open demo mode</button></div>
  </div></div></div>`;
  document.getElementById('retry').onclick = () => location.reload();
  document.getElementById('demo').onclick = async () => { await bootLocal(); start(); };
}

function start() {
  onChange(onStoreChange);
  window.addEventListener('hashchange', () => { window.__navCount++; render(true); });
  window.__navCount = 1;
  render(true);
  hideSplash();
  doReconcile();
  setInterval(() => { if (current && current.screen.tick) rerender(); }, 30000);
}

async function main() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  splashMsg('Connecting');
  const t0 = Date.now();
  const res = await boot();
  const wait = Math.max(0, 900 - (Date.now() - t0));
  await new Promise((r) => setTimeout(r, wait));
  if (!res.ok) return bootError(res);
  if (res.offline) toast('You are offline. Showing saved data, changes will sync later.', 'amber');
  start();
}

setRenderer(render);
void setUser;
main();
