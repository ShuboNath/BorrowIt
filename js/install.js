// "Add to home screen" support. Chrome and Edge (Android, Windows, Mac) fire beforeinstallprompt,
// so the app can show the real install dialog. iPhone Safari has no such event, so we show the steps.
import { icon } from './icons.js';
import { sheet, sheetHead, toast } from './ui.js';
import { refresh } from './nav.js';

let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; refresh(); });
window.addEventListener('appinstalled', () => { deferred = null; toast('BorrowIt is on your home screen', 'teal'); refresh(); });

export function isInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}
const ua = navigator.userAgent;
const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(ua);

export function canOfferInstall() { return !isInstalled(); }
export function bannerDismissed() { try { return localStorage.getItem('borrowit_install_dismissed') === '1'; } catch { return false; } }
export function dismissBanner() { try { localStorage.setItem('borrowit_install_dismissed', '1'); } catch { /* ignore */ } refresh(); }

export async function install() {
  if (deferred) {
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    if (outcome === 'accepted') dismissBanner();
    return;
  }
  const step = (n, html) => `<div class="row top mt12"><span class="pill teal sm" style="min-width:26px;justify-content:center">${n}</span><div class="small">${html}</div></div>`;
  let steps;
  if (isIOS) {
    steps = step(1, 'Open this page in <b>Safari</b>.')
      + step(2, `Tap the <b>Share</b> button ${icon('upload', 16)} at the bottom (or top) of the screen.`)
      + step(3, 'Scroll down and tap <b>Add to Home Screen</b>.')
      + step(4, 'Tap <b>Add</b>. The BorrowIt icon appears on your home screen.');
  } else if (isAndroid) {
    steps = step(1, 'Open this page in <b>Chrome</b>.')
      + step(2, `Tap the menu ${icon('more', 16)} at the top right.`)
      + step(3, 'Tap <b>Add to Home screen</b> or <b>Install app</b>, then <b>Install</b>.');
  } else {
    steps = step(1, 'Open this page in <b>Chrome</b> or <b>Edge</b>.')
      + step(2, 'Click the install icon at the right end of the address bar, or open the browser menu and choose <b>Install BorrowIt</b>.')
      + step(3, 'BorrowIt opens in its own window and gets an icon like any other app.');
  }
  sheet(`${sheetHead('Add BorrowIt to your home screen')}
    <div class="row"><img src="assets/icon-192.png" alt="" style="width:56px;height:56px;border-radius:14px;box-shadow:var(--shadow)"><p class="small sub">Open BorrowIt with one tap, full screen, like a regular app. It also opens without internet.</p></div>
    ${steps}
    <button class="btn primary block mt24" data-close>Got it</button>`);
}

export function installBanner() {
  if (!canOfferInstall() || bannerDismissed()) return '';
  return `<div class="card row mt16" style="padding:12px 14px">
    <img src="assets/icon-192.png" alt="" style="width:44px;height:44px;border-radius:12px">
    <div class="grow"><div class="semi small">Get the BorrowIt app</div><div class="tiny muted">Add it to your home screen, open it with one tap.</div></div>
    <button class="btn primary sm" data-install>Install</button>
    <button class="iconbtn" data-install-dismiss aria-label="Dismiss" style="color:var(--ink-3)">${icon('x', 18)}</button></div>`;
}

// One listener for every Install button in the app
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-install]')) { e.preventDefault(); install(); }
  if (e.target.closest('[data-install-dismiss]')) { e.preventDefault(); dismissBanner(); }
});
