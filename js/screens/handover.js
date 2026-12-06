import { esc, money, compressImage, pickFile } from '../util.js';
import { icon } from '../icons.js';
import { store, photoUrl, uploadPhoto } from '../store.js';
import { booking, item, user, roleIn, other, checklistOf, entriesOf, checklistFor, checklistComplete } from '../logic.js';
import { notice, toast, lightbox, empty, avatar } from '../ui.js';
import { codesFor, matchCode, setEntry, confirmChecklist } from '../actions.js';
import { refresh } from '../nav.js';

const COND = [['good', 'Good'], ['minor', 'Minor wear'], ['damaged', 'Damaged']];
const busy = new Set();
const forceChecklist = new Set(); // offline: the other phone's code status can't arrive yet

function offlineBanner() {
  if (store.mode === 'local') return '';
  const off = !navigator.onLine || store.mode === 'offline-cache';
  return off ? `<div class="notice amber">${icon('wifiOff', 18)}<div><b>Offline: saved on this phone, syncs later.</b>${store.pending ? ` ${store.pending} change${store.pending > 1 ? 's' : ''} waiting.` : ''} Keep going, nothing is lost.</div></div>`
    : `<div class="notice teal">${icon('cloud', 18)}<div>${store.pending ? `Syncing ${store.pending} change${store.pending > 1 ? 's' : ''}` : 'Saved and synced'}. This checklist also works without signal.</div></div>`;
}

function codeStep(b, phase, role) {
  const { mine } = codesFor(b, phase, role);
  const o = other(b); const first = o.display_name.split(' ')[0];
  const c = checklistOf(b, phase);
  const theyMatched = role === 'owner' ? c.borrower_matched : c.owner_matched;
  const iMatched = role === 'owner' ? c.owner_matched : c.borrower_matched;
  return `<div class="card">
      <div class="row">${icon('key', 22)}<h3>Step 1: Swap codes in person</h3></div>
      <p class="small sub mt8">This proves you're both really there. Read your code out loud to ${esc(first)}, then type the code ${esc(first)} reads to you. It works without internet.</p>
      <div class="code-box mt16"><div class="tiny semi" style="color:var(--teal-d)">YOUR CODE, SHOW OR READ IT TO ${esc(first.toUpperCase())}</div><div class="code-big mt4">${esc(mine.slice(0, 3))} ${esc(mine.slice(3))}</div></div>
      ${iMatched ? `<div class="party ok mt16">${icon('checkCircle', 18)}You entered ${esc(first)}'s code</div>` : `
      <div class="field mt16" style="margin-bottom:0"><label for="code">${esc(first)}'s code</label>
        <div class="otp" id="otpwrap"><input class="input" id="code" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" placeholder="6 digits" style="width:100%;height:58px;font-size:26px;font-weight:900;letter-spacing:10px;text-align:center"></div>
        <div class="err-text hidden" id="codeerr">That code doesn't match. Ask ${esc(first)} to read it again.</div></div>
      <button class="btn primary block mt16" id="match">${icon('check', 18)}Confirm code</button>`}
      <div class="party mt12 ${theyMatched ? 'ok' : ''}">${icon(theyMatched ? 'checkCircle' : 'clock', 18)}${theyMatched ? `${esc(first)} entered your code` : `Waiting for ${esc(first)} to enter your code`}</div>
      ${iMatched && !theyMatched ? `<p class="tiny muted mt8 center">Keep this screen open. The checklist opens for both of you once ${esc(first)} has entered your code.</p>
        ${!navigator.onLine || store.mode === 'offline-cache' ? `<button class="btn soft block mt8" id="offcont">${icon('wifiOff', 16)}No signal? ${esc(first)} has entered my code, continue</button>` : ''}` : ''}
    </div>`;
}

function checklistStep(b, phase, role) {
  const it = item(b.item_id); const c = checklistOf(b, phase);
  const ent = entriesOf(c); const pre = phase === 'return' ? entriesOf(checklistOf(b, 'handover')) : null;
  const list = checklistFor(it);
  const done = list.filter((x) => ent[x.key] && ent[x.key].condition && (x.photo === false || ent[x.key].photo_path)).length;
  const iConfirmed = role === 'owner' ? c.owner_ok : c.borrower_ok;
  const comp = checklistComplete(b, phase);
  const o = user(b.owner_id), br = user(b.borrower_id);
  return `
    <div class="card">
      <div class="row between"><div class="row">${icon('checkCircle', 22)}<h3>Step 2: ${phase === 'handover' ? 'Pickup' : 'Return'} checklist</h3></div><span class="pill teal sm">Codes matched</span></div>
      <p class="small sub mt8">Check each part together. ${phase === 'return' ? 'The pickup photo is shown next to each item so you can compare.' : 'Take a clear photo of each part.'} Either of you can fill it in, you both see it live.</p>
      <div class="row mt12 small"><div class="progress grow"><span style="width:${Math.round((done / list.length) * 100)}%"></span></div><b>${done} of ${list.length}</b></div>
      <div class="mt12">${offlineBanner()}</div>
    </div>
    <div class="mt12">${list.map((x, i) => {
      const e = ent[x.key] || {}; const ok = e.condition && (x.photo === false || e.photo_path);
      const p = pre && pre[x.key];
      const lock = iConfirmed;
      return `<div class="ck ${ok ? 'done' : ''}" data-key="${esc(x.key)}">
        <div class="top"><span class="num">${ok ? icon('check', 14) : i + 1}</span><div class="grow"><div class="semi">${esc(x.label)}</div>${e.author_id ? `<div class="tiny muted">Updated by ${esc((user(e.author_id) || {}).display_name || '')}</div>` : ''}</div></div>
        <div class="conds">${COND.map(([k, l]) => `<button type="button" data-cond="${k}" class="${e.condition === k ? `on ${k}` : ''}" ${lock ? 'disabled' : ''}>${l}</button>`).join('')}</div>
        ${x.photo !== false || p ? `<div class="photos">
          ${p && p.photo_path ? `<div class="p"><img src="${esc(photoUrl(p.photo_path))}" data-zoom="${esc(photoUrl(p.photo_path))}" alt=""><span class="lbl">Pickup</span></div>` : ''}
          ${e.photo_path ? `<div class="p"><img src="${esc(photoUrl(e.photo_path))}" data-zoom="${esc(photoUrl(e.photo_path))}" alt=""><span class="lbl">${phase === 'return' ? 'Return' : 'Photo'}</span></div>` : ''}
          ${!lock && x.photo !== false ? `<button type="button" class="take ${e.photo_path ? '' : 'need'}" data-photo>${busy.has(b.id + x.key) ? '<span class="scan" style="width:22px;height:22px;margin:0"><span class="spin" style="border-width:3px"></span></span>' : icon('camera', 22)}${e.photo_path ? 'Retake' : 'Take photo'}</button>` : ''}
        </div>` : ''}
        ${e.condition && e.condition !== 'good' || e.note ? `<input class="input mt8" id="note-${esc(x.key)}" data-note placeholder="Describe the wear or damage" value="${esc(e.note || '')}" ${lock ? 'disabled' : ''}>` : ''}
      </div>`;
    }).join('')}</div>
    <div class="card mt12">
      <div class="grid2"><div class="party ${c.owner_ok ? 'ok' : ''}">${avatar(o, 'sm')}${c.owner_ok ? 'Confirmed' : 'Pending'}</div><div class="party ${c.borrower_ok ? 'ok' : ''}">${avatar(br, 'sm')}${c.borrower_ok ? 'Confirmed' : 'Pending'}</div></div>
      ${iConfirmed ? `<div class="notice teal mt12">${icon('checkCircle', 18)}<div>You confirmed. Waiting for ${esc(other(b).display_name.split(' ')[0])}.</div></div>`
        : `${!comp.ok ? `<p class="tiny muted mt12">${comp.missing.length} check${comp.missing.length > 1 ? 's' : ''} left: choose a condition${list.some((x) => x.photo !== false) ? ' and add a photo' : ''} for each one.</p>` : ''}
          <button class="btn primary block mt12" id="confirm" style="height:52px" ${comp.ok ? '' : 'disabled'}>${icon('checkCircle', 18)}Confirm ${phase === 'handover' ? 'handover' : 'return'}</button>`}
      ${phase === 'handover' && (b.rent_total || b.deposit_amt) ? `<p class="tiny muted mt8 center">When you both confirm${b.rent_total ? `, the rent of ${money(b.rent_total)} is charged` : ''}${b.deposit_amt ? `${b.rent_total ? ' and' : ','} a ${money(b.deposit_amt)} deposit hold is placed` : ''}.</p>` : ''}
    </div>`;
}

function doneStep(b, phase) {
  const it = item(b.item_id);
  if (phase === 'handover') return `<div class="card center"><div class="empty" style="padding:8px"><div class="ic-wrap" style="width:96px;height:96px">${icon('handshake', 50)}</div></div>
      <h1>Handover complete</h1><p class="sub mt8">The ${esc(it.title)} is now with ${esc(user(b.borrower_id).display_name)}.</p>
      <div class="card flat mt16" style="text-align:left">${b.rent_total ? `<div class="kv"><span>Rent charged</span><b>${money(b.rent_total)}</b></div>` : '<div class="kv"><span>Free borrow</span><b>$0</b></div>'}
      ${b.deposit_amt ? `<div class="kv"><span>Deposit hold placed</span><b style="color:var(--orange-d)">${money(b.deposit_amt)}</b></div>` : ''}<div class="kv"><span>Due back</span><b>${new Date(b.due_at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</b></div></div>
      <a class="btn primary block mt16" href="#/booking/${b.id}">View booking</a></div>`;
  return `<div class="card center"><div class="empty" style="padding:8px"><div class="ic-wrap" style="width:96px;height:96px">${icon('checkCircle', 50)}</div></div>
      <h1>Item returned</h1><p class="sub mt8">${roleIn(b) === 'owner' ? 'Now confirm the condition, or open a dispute if something is wrong.' : `Thanks! ${esc(user(b.owner_id).display_name.split(' ')[0])} will confirm the condition${b.deposit_amt ? ' and release your deposit' : ''}.`}</p>
      <a class="btn primary block mt16" href="#/booking/${b.id}">${roleIn(b) === 'owner' ? 'Check and confirm' : 'View booking'}</a></div>`;
}

export const screen = {
  title: 'Handover', back: true, tab: 'bookings',
  render({ id, phase }) {
    const b = booking(id); const role = b && roleIn(b);
    if (!b || !role) return { html: `<div class="page">${empty('calendar', 'Booking not found', '')}</div>` };
    const it = item(b.item_id);
    const c = checklistOf(b, phase);
    const title = phase === 'handover' ? 'Pickup handover' : 'Return';
    if (!c) return { title, html: `<div class="page">${empty('clock', 'Not ready yet', 'The owner has to approve the request first.', `<a class="btn primary" href="#/booking/${b.id}">Back to booking</a>`)}</div>` };
    const both = c.owner_ok && c.borrower_ok;
    const finished = both && ((phase === 'handover' && b.status !== 'approved') || (phase === 'return' && !['active'].includes(b.status)));
    if (!both && ((phase === 'handover' && b.status !== 'approved') || (phase === 'return' && b.status !== 'active'))) {
      return { title, html: `<div class="page">${empty('info', 'This step is not open', `The booking is ${b.status}.`, `<a class="btn primary" href="#/booking/${b.id}">Back to booking</a>`)}</div>` };
    }
    const iMatched = role === 'owner' ? c.owner_matched : c.borrower_matched;
    const matched = (c.owner_matched && c.borrower_matched) || (iMatched && forceChecklist.has(b.id + phase)); // codes stay visible until both people have entered them
    let body;
    if (finished) body = doneStep(b, phase);
    else if (both) body = `<div class="card center"><div class="scan"><div class="spin"></div>${icon('refresh', 40)}</div><h2>Finishing up</h2><p class="small muted mt4">Waiting for the owner's app to confirm. This needs a connection on at least one phone.</p></div>`;
    else body = matched ? checklistStep(b, phase, role) : codeStep(b, phase, role);
    return {
      title,
      html: `<div class="page"><div class="row mb" style="margin-bottom:12px">${icon(it.icon || 'box', 20)}<div class="semi grow ellipsis">${esc(it.title)}</div><span class="tiny muted">with ${esc(other(b).display_name)}</span></div>${body}</div>`,
    };
  },
  bind(el, { id, phase }) {
    const b = booking(id); if (!b) return; const role = roleIn(b);
    el.querySelectorAll('[data-zoom]').forEach((im) => im.onclick = () => lightbox(im.dataset.zoom));
    const off = el.querySelector('#offcont');
    if (off) off.onclick = () => { forceChecklist.add(b.id + phase); refresh(); };
    const code = el.querySelector('#code');
    const match = el.querySelector('#match');
    if (code && match) {
      code.oninput = () => { code.value = code.value.replace(/\D/g, '').slice(0, 6); el.querySelector('#otpwrap').classList.remove('bad'); el.querySelector('#codeerr').classList.add('hidden'); if (code.value.length === 6) match.click(); };
      match.onclick = async () => {
        if (code.value.length !== 6) { toast('Enter all 6 digits', 'amber'); return; }
        const ok = await matchCode(b, phase, role, code.value);
        if (!ok) { el.querySelector('#otpwrap').classList.add('bad'); el.querySelector('#codeerr').classList.remove('hidden'); return; }
        toast('Code matched', 'teal');
      };
    }
    el.querySelectorAll('.ck').forEach((ck) => {
      const key = ck.dataset.key;
      ck.querySelectorAll('[data-cond]').forEach((btn) => btn.onclick = () => setEntry(b, phase, key, { condition: btn.dataset.cond }));
      const ph = ck.querySelector('[data-photo]');
      if (ph) ph.onclick = async () => {
        const [f] = await pickFile({ capture: 'environment' });
        if (!f) return;
        busy.add(b.id + key);
        try {
          const blob = await compressImage(f, 1280, 0.72);
          const path = await uploadPhoto(blob, `checklists/${b.id}`);
          await setEntry(b, phase, key, { photo_path: path });
        } catch (e) { toast(`Could not save the photo: ${e.message}`, 'red'); } finally { busy.delete(b.id + key); }
      };
      const note = ck.querySelector('[data-note]');
      if (note) note.onchange = () => setEntry(b, phase, key, { note: note.value.trim() });
    });
    const confirm = el.querySelector('#confirm');
    if (confirm) confirm.onclick = async () => {
      confirm.disabled = true;
      try { await confirmChecklist(b, phase, role); toast('Confirmed', 'teal'); } catch (e) { confirm.disabled = false; toast(e.message, 'red'); }
    };
  },
};
