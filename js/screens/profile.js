import { esc, money, fmtDate, fmtDateTime, plural } from '../util.js';
import { icon, stars } from '../icons.js';
import { me, all, setUser, store } from '../store.js';
import { user, userRating, userReviews, item, isVerified, hasCard, hasBank, visibleItems, isBlocked } from '../logic.js';
import { avatar, verifiedBadge, itemCard, empty, notice, toast, confirmDialog, sheet, sheetHead, testLabel } from '../ui.js';
import { addPaymentAccount, removePaymentAccount, updateProfile, deleteAccount, unblock, block } from '../actions.js';
import { reportSheet } from './item.js';
import { AREAS } from './auth.js';
import { go } from '../nav.js';
import { canOfferInstall } from '../install.js';

function reviewList(uid, max = 50) {
  const rs = userReviews(uid).slice(0, max);
  if (!rs.length) return '<p class="small muted">No reviews yet.</p>';
  return rs.map((r) => { const a = user(r.author_id); return `<div class="row top mt12">${avatar(a, 'sm')}<div class="grow"><div class="row between"><span class="semi small">${esc(a ? a.display_name : '')}</span><span class="tiny muted">${fmtDate(r.created_at)}</span></div>${stars(r.stars, 13)}<p class="small mt4">${esc(r.body)}</p>
    ${r.author_id !== store.userId ? `<button class="btn ghost sm" data-report-review="${r.id}" style="height:26px;padding:0;font-size:12px;color:var(--ink-3)">${icon('flag', 12)}Report</button>` : ''}</div></div>`; }).join('');
}
function bindReviewReports(el) { el.querySelectorAll('[data-report-review]').forEach((b) => b.onclick = () => reportSheet('review', b.dataset.reportReview)); }

function header(u, own) {
  const r = userRating(u.id);
  const lent = all('bookings').filter((b) => b.owner_id === u.id && ['settled', 'active', 'returned'].includes(b.status)).length;
  const borrowed = all('bookings').filter((b) => b.borrower_id === u.id && ['settled', 'active', 'returned'].includes(b.status)).length;
  return `<div class="card center">
    <div style="display:flex;justify-content:center">${avatar(u, 'lg')}</div>
    <h2 class="mt8">${esc(u.display_name)}</h2><div class="small muted">@${esc(u.username)}, ${esc(u.area || '')}</div>
    <div class="row mt8" style="justify-content:center">${verifiedBadge(u)}</div>
    ${u.bio ? `<p class="small sub mt8">${esc(u.bio)}</p>` : ''}
    <div class="stats mt16"><div class="stat"><div class="v">${r.count ? r.avg.toFixed(1) : 'New'}</div><div class="l">${r.count ? plural(r.count, 'review') : 'No reviews'}</div></div>
      <div class="stat"><div class="v">${lent}</div><div class="l">Times lent</div></div><div class="stat"><div class="v">${borrowed}</div><div class="l">Times borrowed</div></div></div>
    <p class="tiny muted mt12">Member since ${fmtDate(u.created_at, { year: true })}</p>
    ${own ? '' : ''}</div>`;
}

export const screen = {
  title: 'Profile', tab: 'profile',
  render() {
    const u = me();
    const isSupport = u.role === 'support';
    const row = (href, ic, label, extra = '') => `<a class="li" href="${href}">${icon(ic, 20)}<span class="grow semi">${label}</span>${extra}${icon('right', 18, 'chev')}</a>`;
    return {
      html: `<div class="page">
        ${header(u, true)}
        ${!isVerified(u) ? `<div class="mt12">${notice('amber', 'shield', '<b>You are not verified yet.</b> Verify your ID to lend, borrow and chat. <a href="#/verify">Verify now</a>')}</div>` : ''}
        <div class="list mt16">
          ${row('#/profile/edit', 'edit', 'Edit profile')}
          ${row('#/verify', 'shieldCheck', 'Identity verification', isVerified(u) ? '<span class="pill teal sm">Verified</span>' : '<span class="pill amber sm">Not verified</span>')}
          ${isSupport ? row('#/support', 'scale', 'Support console') : `
          ${row('#/payments', 'card', 'Payment methods', `<span class="tiny muted">${hasCard() ? 'Card' : 'No card'}${hasBank() ? ', bank' : ''}</span>`)}
          ${row('#/transactions', 'receipt', 'Transaction history')}
          ${row('#/lend', 'box', 'Your listings')}
          ${row('#/blocked', 'slash', 'Blocked users')}`}
          ${row('#/privacy', 'lock', 'Privacy and your data')}
          ${canOfferInstall() ? `<a class="li" href="#" data-install>${icon('plusCircle', 20)}<span class="grow semi">Add BorrowIt to home screen</span>${icon('right', 18, 'chev')}</a>` : ''}
        </div>
        ${!isSupport ? `<div class="card mt16"><h3>Reviews about you</h3>${reviewList(u.id, 5)}</div>` : ''}
        <button class="btn block mt16" id="logout">${icon('logout', 18)}Sign out</button>
        <p class="center tiny muted mt16">BorrowIt prototype, SOEN 6841. ${store.mode === 'local' ? 'Demo mode.' : 'Connected to Supabase.'}</p>
      </div>`,
    };
  },
  bind(el) {
    el.querySelector('#logout').onclick = () => { setUser(null); go('#/login', { replace: true }); };
    bindReviewReports(el);
  },
};

export const publicProfile = {
  title: 'Profile', back: true, tab: 'search',
  render({ id }) {
    const u = user(id);
    if (!u || u.deleted) return { html: `<div class="page">${empty('user', 'Profile not available', '')}</div>` };
    if (id === store.userId) return { redirect: '#/profile' };
    const items = visibleItems().filter((it) => it.owner_id === id);
    const blocked = isBlocked(store.userId, id);
    return {
      title: u.display_name,
      html: `<div class="page wide"><div class="detail"><div>
        ${items.length ? `<h3 class="mb">Listings</h3><div class="grid-items mt12">${items.map((it) => itemCard(it, u)).join('')}</div>` : `<div class="card">${empty('box', 'No listings right now', `${esc(u.display_name.split(' ')[0])} hasn't listed anything you can see.`)}</div>`}
        <div class="card mt16"><h3>Reviews</h3>${reviewList(id)}</div>
      </div><div class="side">${header(u)}
        ${blocked ? `<div class="mt12">${notice('gray', 'slash', 'You blocked this person.')}</div>` : ''}
        <div class="row mt12" style="justify-content:center"><button class="btn ghost sm" id="rep">${icon('flag', 16)}Report or block</button></div></div></div></div>`,
    };
  },
  bind(el, { id }) { const r = el.querySelector('#rep'); if (r) r.onclick = () => reportSheet('user', id, id); bindReviewReports(el); },
};

export const edit = {
  title: 'Edit profile', back: '#/profile', tab: 'profile', live: false,
  render() {
    const u = me();
    return {
      html: `<div class="page"><div class="card">
        <div class="field"><label for="n">Full name</label><input class="input" id="n" value="${esc(u.display_name)}"></div>
        <div class="field"><label for="b">About you</label><textarea class="input" id="b" placeholder="A few words for your neighbours">${esc(u.bio || '')}</textarea></div>
        <div class="field"><label for="a">Area</label><select class="input" id="a">${AREAS.map((a, i) => `<option value="${i}" ${a.label === u.area ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}${AREAS.some((a) => a.label === u.area) ? '' : `<option value="-1" selected>${esc(u.area || '')}</option>`}</select></div>
        <div class="field"><label for="p">New password</label><input class="input" id="p" type="password" placeholder="Leave empty to keep it"></div>
        <button class="btn primary block" id="save">Save</button></div></div>`,
    };
  },
  bind(el) {
    el.querySelector('#save').onclick = async () => {
      const name = el.querySelector('#n').value.trim(); if (name.length < 2) return toast('Enter your name', 'red');
      const patch = { display_name: name, bio: el.querySelector('#b').value.trim() };
      const ai = Number(el.querySelector('#a').value); if (ai >= 0) Object.assign(patch, { area: AREAS[ai].label, lat: AREAS[ai].lat, lng: AREAS[ai].lng });
      const pw = el.querySelector('#p').value; if (pw) { if (pw.length < 3) return toast('Password needs at least 3 characters', 'red'); patch.password = pw; }
      await updateProfile(patch); toast('Profile saved', 'teal'); go('#/profile', { replace: true });
    };
  },
};

export const payments = {
  title: 'Payment methods', back: '#/profile', tab: 'profile',
  render() {
    const accts = all('payment_accounts').filter((p) => p.user_id === store.userId);
    const cards = accts.filter((p) => p.kind === 'card'), banks = accts.filter((p) => p.kind === 'bank');
    return {
      html: `<div class="page">
        <div class="center">${testLabel('Test screens: use sample numbers only, nothing is charged')}</div>
        <div class="card mt12"><div class="row between"><h3>${icon('card', 20)} Cards</h3><button class="btn soft sm" id="addcard">${icon('plus', 16)}Add card</button></div>
          <p class="tiny muted mt4">Used for rent and refundable deposit holds.</p>
          ${cards.length ? `<div class="col mt12">${cards.map((c) => `<div class="row party">${icon('card', 20)}<span class="grow">${esc(c.brand)} ending ${esc(c.last4)}</span><button class="iconbtn" data-del="${c.id}" aria-label="Remove">${icon('trash', 18)}</button></div>`).join('')}</div>` : '<p class="small muted mt12">No card yet.</p>'}</div>
        <div class="card"><div class="row between"><h3>${icon('bank', 20)} Bank account</h3><button class="btn soft sm" id="addbank">${icon('plus', 16)}Add bank</button></div>
          <p class="tiny muted mt4">Where your rental payouts go.</p>
          ${banks.length ? `<div class="col mt12">${banks.map((c) => `<div class="row party">${icon('bank', 20)}<span class="grow">${esc(c.brand)}, account ending ${esc(c.last4)}</span><button class="iconbtn" data-del="${c.id}" aria-label="Remove">${icon('trash', 18)}</button></div>`).join('')}</div>` : '<p class="small muted mt12">No bank account yet.</p>'}</div>
      </div>`,
    };
  },
  bind(el, { query }) {
    el.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (await confirmDialog({ title: 'Remove this payment method?', body: 'You can add it again later.', ok: 'Remove', tone: 'danger solid' })) { await removePaymentAccount(b.dataset.del); toast('Removed'); } });
    const done = () => { if (query.back) go(query.back, { replace: true }); };
    el.querySelector('#addcard').onclick = () => cardSheet(done);
    el.querySelector('#addbank').onclick = () => bankSheet(done);
    if (query.add === 'card' && !window.__openedAdd) { window.__openedAdd = true; setTimeout(() => { window.__openedAdd = false; cardSheet(done); }, 50); }
    if (query.add === 'bank' && !window.__openedAdd) { window.__openedAdd = true; setTimeout(() => { window.__openedAdd = false; bankSheet(done); }, 50); }
  },
};

function cardSheet(done) {
  sheet(`${sheetHead('Add a card')}<div class="center" style="margin-bottom:12px">${testLabel('Use test card 4242 4242 4242 4242')}</div>
    <div class="field"><label for="cn">Card number</label><input class="input" id="cn" inputmode="numeric" placeholder="4242 4242 4242 4242" autocomplete="off"></div>
    <div class="grid2"><div class="field"><label for="ce">Expiry</label><input class="input" id="ce" placeholder="12/29" autocomplete="off"></div><div class="field"><label for="cc">CVC</label><input class="input" id="cc" inputmode="numeric" placeholder="123" autocomplete="off"></div></div>
    <div class="field"><label for="ch">Name on card</label><input class="input" id="ch" value="${esc(me().display_name)}"></div>
    <div class="err-text hidden" id="cerr"></div><button class="btn primary block mt8" id="ok">Save card</button>`, {
    onMount: (s, close) => {
      const cn = s.querySelector('#cn');
      cn.oninput = () => { cn.value = cn.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim(); };
      const ce = s.querySelector('#ce'); ce.oninput = () => { let v = ce.value.replace(/\D/g, '').slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + '/' + v.slice(2); ce.value = v; };
      s.querySelector('#ok').onclick = async () => {
        const num = cn.value.replace(/\D/g, ''); const err = s.querySelector('#cerr');
        const bad = (m) => { err.textContent = m; err.classList.remove('hidden'); };
        if (num.length < 15) return bad('Enter a full card number');
        if (!/^\d{2}\/\d{2}$/.test(ce.value)) return bad('Enter the expiry as MM/YY');
        if (s.querySelector('#cc').value.length < 3) return bad('Enter the 3-digit CVC');
        const brand = num[0] === '4' ? 'Visa' : num[0] === '5' ? 'Mastercard' : num[0] === '3' ? 'Amex' : 'Card';
        await addPaymentAccount('card', { brand, last4: num.slice(-4), holder: s.querySelector('#ch').value.trim() });
        close(); toast(`${brand} ending ${num.slice(-4)} added`, 'teal'); done();
      };
    },
  });
}
function bankSheet(done) {
  const banks = ['Desjardins', 'RBC Royal Bank', 'TD Canada Trust', 'BMO', 'Scotiabank', 'CIBC', 'National Bank', 'Tangerine'];
  sheet(`${sheetHead('Add a bank account')}<div class="center" style="margin-bottom:12px">${testLabel('Use sample numbers only')}</div>
    <div class="field"><label for="bk">Bank</label><select class="input" id="bk">${banks.map((b) => `<option>${b}</option>`).join('')}</select></div>
    <div class="grid3"><div class="field"><label for="tr">Transit</label><input class="input" id="tr" inputmode="numeric" placeholder="12345"></div><div class="field"><label for="in">Institution</label><input class="input" id="in" inputmode="numeric" placeholder="815"></div><div class="field"><label for="ac">Account</label><input class="input" id="ac" inputmode="numeric" placeholder="1234567"></div></div>
    <div class="err-text hidden" id="berr"></div><button class="btn primary block mt8" id="ok">Save bank account</button>`, {
    onMount: (s, close) => {
      s.querySelector('#ok').onclick = async () => {
        const tr = s.querySelector('#tr').value.replace(/\D/g, ''), ins = s.querySelector('#in').value.replace(/\D/g, ''), ac = s.querySelector('#ac').value.replace(/\D/g, '');
        const err = s.querySelector('#berr');
        if (tr.length !== 5 || ins.length !== 3 || ac.length < 5) { err.textContent = 'Transit has 5 digits, institution 3, account at least 5'; err.classList.remove('hidden'); return; }
        const bank = s.querySelector('#bk').value;
        await addPaymentAccount('bank', { brand: bank, last4: ac.slice(-3), holder: me().display_name });
        close(); toast(`${bank} account added`, 'teal'); done();
      };
    },
  });
}

export const transactions = {
  title: 'Transactions', back: '#/profile', tab: 'profile',
  render() {
    const pays = all('payments').filter((p) => p.user_id === store.userId).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const IN = ['payout', 'deposit_release', 'compensation'];
    const sumIn = pays.filter((p) => ['payout', 'compensation'].includes(p.kind)).reduce((s, p) => s + Number(p.amount), 0);
    const sumOut = pays.filter((p) => ['rent', 'late_fee', 'extension', 'deposit_capture'].includes(p.kind)).reduce((s, p) => s + Number(p.amount), 0);
    return {
      html: `<div class="page">
        <div class="grid2"><div class="stat"><div class="v">${money(sumIn)}</div><div class="l">Earned from lending</div></div><div class="stat"><div class="v">${money(sumOut)}</div><div class="l">Spent on rentals</div></div></div>
        ${pays.length ? `<div class="list mt16">${pays.map((p) => { const b = all('bookings').find((x) => x.id === p.booking_id); const it = b && item(b.item_id); return `
          <div class="li" data-receipt="${p.id}">${icon(p.kind === 'deposit_hold' ? 'shield' : IN.includes(p.kind) ? 'dollar' : 'receipt', 20)}<div class="grow"><div class="semi small">${esc(p.label)}</div><div class="tiny muted">${esc(it ? it.title : '')}, ${fmtDate(p.created_at)}${p.status === 'held' ? ', on hold' : ''}</div></div>
          <b style="color:${IN.includes(p.kind) ? 'var(--teal-d)' : p.kind === 'deposit_hold' ? 'var(--orange-d)' : 'var(--ink)'}">${IN.includes(p.kind) ? '+' : p.kind === 'deposit_hold' ? '' : '-'}${money(p.amount, { cents: 'auto' })}</b></div>`; }).join('')}</div>`
          : `<div class="card mt16">${empty('receipt', 'No transactions yet', 'Rent, deposits and payouts will show up here.')}</div>`}
        <div class="center mt16">${testLabel('Prototype: no real money moves')}</div>
      </div>`,
    };
  },
  bind(el) {
    el.querySelectorAll('[data-receipt]').forEach((li) => li.onclick = () => {
      const p = all('payments').find((x) => x.id === li.dataset.receipt); const b = all('bookings').find((x) => x.id === p.booking_id); const it = b && item(b.item_id);
      sheet(`${sheetHead('Receipt')}<div class="center"><img src="assets/logo-full.png" alt="" style="width:140px;margin:0 auto"></div>
        <div class="card flat mt12"><div class="kv"><span>Receipt no.</span><b>BI-${p.id.slice(-8).toUpperCase()}</b></div><div class="kv"><span>Date</span><b>${fmtDateTime(p.created_at)}</b></div>
        <div class="kv"><span>Item</span><b>${esc(it ? it.title : '')}</b></div>${b ? `<div class="kv"><span>Booking</span><b>${fmtDate(b.start_date)} to ${fmtDate(b.end_date)}</b></div><div class="kv"><span>Owner</span><b>${esc(user(b.owner_id).display_name)}</b></div><div class="kv"><span>Borrower</span><b>${esc(user(b.borrower_id).display_name)}</b></div>` : ''}
        <div class="kv"><span>Description</span><b>${esc(p.label)}</b></div><div class="kv total"><span>Amount</span><span>${money(p.amount, { cents: true })} ${'CAD'}</span></div></div>
        <div class="center mt12">${testLabel('Sample receipt')}</div>`);
    });
  },
};

export const privacy = {
  title: 'Privacy and your data', back: '#/profile', tab: 'profile', live: false,
  render() {
    return {
      html: `<div class="page">
        <div class="card"><h3>What BorrowIt keeps</h3><div class="col mt12 small">
          <div class="row top">${icon('check', 18)}<span>Your name, username, postal area and the result of your ID check.</span></div>
          <div class="row top">${icon('check', 18)}<span>Your listings, bookings, checklists, messages and reviews.</span></div>
          <div class="row top">${icon('x', 18)}<span>Never your ID or selfie images, full card or bank numbers, or your live location.</span></div></div></div>
        <div class="card"><h3>Download your data</h3><p class="small sub mt4">Get a copy of everything linked to your account.</p><button class="btn block mt12" id="dl">${icon('upload', 18)}Download my data</button></div>
        <div class="card"><h3 style="color:var(--red)">Delete your account</h3><p class="small sub mt4">Your listings are removed and your personal data is erased. Completed bookings stay anonymous for the other person's records (Quebec Law 25).</p><button class="btn danger block mt12" id="del">${icon('trash', 18)}Delete my account</button></div>
      </div>`,
    };
  },
  bind(el) {
    el.querySelector('#dl').onclick = () => {
      const uid = store.userId;
      const data = { profile: (({ password, ...x }) => x)(me()), listings: all('items').filter((i) => i.owner_id === uid), bookings: all('bookings').filter((b) => b.owner_id === uid || b.borrower_id === uid),
        messages: all('messages').filter((m) => m.owner_id === uid || m.other_id === uid), reviews: all('reviews').filter((r) => r.author_id === uid || r.target_id === uid), payments: all('payments').filter((p) => p.user_id === uid) };
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = `borrowit-data-${me().username}.json`; a.click();
    };
    el.querySelector('#del').onclick = async () => {
      const active = all('bookings').some((b) => (b.owner_id === store.userId || b.borrower_id === store.userId) && ['approved', 'active', 'returned', 'disputed'].includes(b.status));
      if (active) return toast('Finish your ongoing bookings before deleting your account', 'amber');
      if (await confirmDialog({ title: 'Delete your account?', body: 'This cannot be undone.', ok: 'Delete account', tone: 'danger solid' })) { await deleteAccount(); setUser(null); go('#/login', { replace: true }); toast('Your account was deleted'); }
    };
  },
};

export const blocked = {
  title: 'Blocked users', back: '#/profile', tab: 'profile',
  render() {
    const list = all('blocks').filter((b) => b.blocker_id === store.userId);
    return { html: `<div class="page">${list.length ? `<div class="list">${list.map((b) => { const u = user(b.blocked_id); return `<div class="li">${avatar(u)}<span class="grow semi">${esc(u ? u.display_name : '')}</span><button class="btn sm" data-unblock="${b.id}">Unblock</button></div>`; }).join('')}</div>` : `<div class="card">${empty('slash', 'No blocked users', 'People you block appear here.')}</div>`}</div>` };
  },
  bind(el) { el.querySelectorAll('[data-unblock]').forEach((b) => b.onclick = async () => { await unblock(b.dataset.unblock); toast('Unblocked'); }); },
};
void block; void hasBank;
