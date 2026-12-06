import { esc, money, fmtDate, fmtKm, plural } from '../util.js';
import { icon } from '../icons.js';
import { me, all, photoUrl } from '../store.js';
import { item, user, category, itemPhotos, distanceTo, itemDeposit, checklistFor, isVerified, userRating, modeLabel, STATUS_LABEL } from '../logic.js';
import { avatar, verifiedBadge, ratingInline, modePill, notice, lightbox, sheet, sheetHead, toast, confirmDialog, statusPill, empty } from '../ui.js';
import { calendarHtml, bindCalendar } from '../calendar.js';
import { report, block, setItemStatus } from '../actions.js';
import { go } from '../nav.js';

const cal = { month: null, itemId: null };

export function gallery(it) {
  const photos = itemPhotos(it.id);
  const cat = category(it.category_id);
  if (!photos.length) return `<div class="gallery"><div class="thumb" style="width:100%;height:100%">${icon(it.icon || (cat && cat.icon) || 'box', 96)}</div></div>`;
  return `<div class="gallery"><div class="track">${photos.map((p) => `<img src="${esc(photoUrl(p.path))}" data-zoom="${esc(photoUrl(p.path))}" alt="">`).join('')}</div>
    ${photos.length > 1 ? `<div class="dots">${photos.map((_, i) => `<span class="${i ? '' : 'on'}"></span>`).join('')}</div>` : ''}</div>`;
}

export function conditionsHtml(it) {
  const rows = [];
  rows.push(['calendar', `Rental length ${it.min_days === it.max_days ? `${it.min_days} day${it.min_days > 1 ? 's' : ''}` : `${it.min_days} to ${it.max_days} days`}`]);
  if (it.mode === 'both') rows.push(['gift', `Free for up to ${plural(Number(it.free_days_max), 'day')}, then ${money(it.daily_price)}/day`]);
  if (Number(it.late_fee) > 0 && it.mode !== 'borrow') rows.push(['clock', `Late fee ${money(it.late_fee)} per day after the due time`]);
  rows.push(['map', `Pickup: ${esc(it.pickup_area || 'arranged in chat')}`]);
  if (it.available_to) rows.push(['calendar', `Available until ${fmtDate(it.available_to, { year: true })}`]);
  return `<div class="col gap6">${rows.map(([ic, t]) => `<div class="row small">${icon(ic, 18)}<span>${t}</span></div>`).join('')}</div>`;
}

export const screen = {
  title: 'Item', back: '#/', tab: 'search',
  render({ id }) {
    const it = item(id);
    if (!it || it.status === 'deleted') return { title: 'Not found', html: `<div class="page">${empty('box', 'This item is no longer listed', 'The owner removed it.', '<a class="btn primary" href="#/">Back to search</a>')}</div>` };
    const u = me(); const owner = user(it.owner_id); const mine = it.owner_id === u.id;
    const cat = category(it.category_id); const dep = itemDeposit(it); const d = distanceTo(it);
    if (cal.itemId !== id) { cal.itemId = id; cal.month = new Date(); cal.month.setDate(1); }
    const r = userRating(owner.id);
    const list = checklistFor(it);
    const itemBookings = mine ? all('bookings').filter((b) => b.item_id === it.id && !['declined', 'cancelled'].includes(b.status)).sort((a, b) => (a.start_date < b.start_date ? 1 : -1)) : [];
    const price = it.mode === 'borrow' ? '<span class="bold" style="font-size:26px;color:var(--teal-s)">Free</span>'
      : `<span class="bold" style="font-size:26px;color:var(--teal-d)">${money(it.daily_price)}</span><span class="sub">/day</span>${it.mode === 'both' ? `<span class="small muted"> or free up to ${plural(Number(it.free_days_max), 'day')}</span>` : ''}`;
    const side = `
      <div class="mobile-only" style="margin-bottom:12px">${gallery(it)}</div>
      <div class="card">
        <div class="row wrap gap6">${modePill(it)}<span class="pill gray sm">${icon(cat ? cat.icon : 'box', 13)}${esc(cat ? cat.name : '')}</span>${it.status === 'paused' ? '<span class="pill amber sm">Paused</span>' : ''}</div>
        <h1 class="mt8">${esc(it.title)}</h1>
        <div class="row mt8">${price}</div>
        ${d != null && !mine ? `<div class="small muted mt4">${icon('map', 14)} ${fmtKm(d)} away, ${esc(it.pickup_area || '')}</div>` : ''}
        ${dep ? `<div class="deposit-box mt16"><div class="row between"><div><div class="semi small">Refundable deposit hold</div><div class="amt">${money(dep)}</div></div>${icon('shield', 34)}</div>
          <div class="small mt4">Held on your card at handover, released after the return checklist. Not charged unless there's a problem.</div></div>`
          : `<div class="notice teal mt16">${icon('checkCircle', 18)}<div>No deposit needed for this item.</div></div>`}
        ${mine ? `
          <div class="col mt16">
            <a class="btn primary block" href="#/lend/edit/${it.id}">${icon('edit', 18)}Edit listing</a>
            <button class="btn block" id="pause">${it.status === 'paused' ? `${icon('play', 18)}Resume listing` : `${icon('pause', 18)}Pause listing`}</button>
          </div>`
          : `<div class="col mt16">
            <a class="btn primary block" href="#/request/${it.id}">${icon('calendar', 18)}${it.mode === 'borrow' ? 'Request to borrow' : it.mode === 'rent' ? 'Request to rent' : 'Request this item'}</a>
            <button class="btn block" id="msg">${icon('chat', 18)}Message ${esc(owner.display_name.split(' ')[0])}</button>
          </div>`}
      </div>
      <a class="card row mt12" href="#/user/${owner.id}" style="color:inherit">
        ${avatar(owner)}<div class="grow"><div class="semi">${esc(owner.display_name)}${mine ? ' (you)' : ''}</div><div class="row gap6 wrap">${verifiedBadge(owner)}${r.count ? `<span class="tiny muted">${r.avg.toFixed(1)} stars, ${plural(r.count, 'review')}</span>` : ''}</div></div>${icon('right', 20, 'chev')}
      </a>`;
    const main = `
      <div class="desktop-block">${gallery(it)}</div>
      <div class="card mt12"><h3>About this item</h3><p class="sub mt8" style="white-space:pre-line">${esc(it.description)}</p>
        <div class="row between mt12 small"><span class="muted">Declared value</span><b>${money(it.declared_value)}</b></div></div>
      <div class="card"><h3>Conditions</h3><div class="mt12">${conditionsHtml(it)}</div>
        ${it.rules ? `<div class="notice gray mt12">${icon('info', 18)}<div><b>Owner's rules</b><br>${esc(it.rules)}</div></div>` : ''}</div>
      <div class="card"><h3>${icon('checkCircle', 18)} Handover checklist</h3><p class="small muted mt4">Both of you check these at pickup and return, with photos, so the condition is agreed and recorded.</p>
        <div class="col gap6 mt12">${list.map((c, i) => `<div class="row small"><span class="pill teal sm" style="min-width:26px;justify-content:center">${i + 1}</span><span class="grow">${esc(c.label)}</span>${c.photo !== false ? `<span class="tiny muted">${icon('camera', 14)} photo</span>` : ''}</div>`).join('')}</div></div>
      <div class="card"><h3>Availability</h3><div class="mt12" id="cal">${calendarHtml({ itemId: it.id, month: cal.month, min: it.available_from, max: it.available_to })}</div></div>
      ${mine ? `<div class="card"><h3>Bookings for this item</h3>${itemBookings.length ? `<div class="col mt12">${itemBookings.map((b) => `<a class="row" href="#/booking/${b.id}" style="color:inherit">${avatar(user(b.borrower_id), 'sm')}<div class="grow"><div class="semi small">${esc(user(b.borrower_id).display_name)}</div><div class="tiny muted">${fmtDate(b.start_date)} to ${fmtDate(b.end_date)}, ${b.mode === 'rent' ? money(b.rent_total) : 'free'}</div></div>${statusPill(b)}</a>`).join('')}</div>` : '<p class="small muted mt8">No bookings yet.</p>'}</div>` : ''}
      ${!mine ? `<div class="row mt16" style="justify-content:center"><button class="btn ghost sm" id="report">${icon('flag', 16)}Report listing</button></div>` : ''}`;
    return { title: it.title, html: `<div class="page wide"><div class="detail item-detail"><div>${main}</div><div class="side">${side}</div></div></div>` };
  },
  bind(el, { id }) {
    const it = item(id); if (!it) return;
    el.querySelectorAll('.gallery').forEach((g) => {
      const track = g.querySelector('.track'); if (!track) return;
      track.onscroll = () => { const i = Math.round(track.scrollLeft / track.clientWidth); g.querySelectorAll('.dots span').forEach((s, j) => s.classList.toggle('on', i === j)); };
      track.querySelectorAll('[data-zoom]').forEach((im) => im.onclick = () => lightbox(im.dataset.zoom));
    });
    const calEl = el.querySelector('#cal');
    const drawCal = () => { calEl.innerHTML = calendarHtml({ itemId: it.id, month: cal.month, min: it.available_from, max: it.available_to }); bindCalendar(calEl, cal, drawCal); };
    bindCalendar(calEl, cal, drawCal);
    const msg = el.querySelector('#msg');
    if (msg) msg.onclick = () => {
      if (!isVerified()) { toast('Verify your ID to chat with owners', 'amber', () => go('#/verify')); return go('#/verify'); }
      go(`#/chat/${it.id}/${me().id}`);
    };
    const pause = el.querySelector('#pause');
    if (pause) pause.onclick = async () => { await setItemStatus(it.id, it.status === 'paused' ? 'active' : 'paused'); toast(it.status === 'paused' ? 'Listing resumed' : 'Listing paused, it is hidden from search', 'teal'); };
    const rep = el.querySelector('#report');
    if (rep) rep.onclick = () => reportSheet('item', it.id, it.owner_id);
  },
};

export function reportSheet(type, targetId, userId) {
  const reasons = type === 'review' ? ['False or misleading', 'Offensive language', 'Not about this booking', 'Other']
    : type === 'user' ? ['Suspicious behaviour', 'No-show at handover', 'Harassment', 'Fake identity', 'Other']
      : ['Item is not as described', 'Prohibited or unsafe item', 'Suspected scam', 'Other'];
  sheet(`${sheetHead(type === 'user' ? 'Report or block' : 'Report')}
    <div class="label">What's wrong?</div>
    <div class="col mt8" id="reasons">${reasons.map((r, i) => `<label class="check"><input type="radio" name="r" value="${esc(r)}" ${i ? '' : 'checked'}><span>${esc(r)}</span></label>`).join('')}</div>
    <div class="field mt16"><label for="rd">Details (optional)</label><textarea class="input" id="rd" placeholder="Tell our support team what happened"></textarea></div>
    ${userId && type !== 'review' ? `<label class="check small"><input type="checkbox" id="blk"><span>Also block this person. You won't see each other's listings or messages.</span></label>` : ''}
    <div class="btn-row mt16"><button class="btn" data-close>Cancel</button><button class="btn danger solid" id="send">Send report</button></div>`, {
    onMount: (s, close) => {
      s.querySelector('#send').onclick = async () => {
        const reason = s.querySelector('input[name=r]:checked').value;
        await report(type, targetId, reason, s.querySelector('#rd').value);
        const blk = s.querySelector('#blk');
        if (blk && blk.checked) { await block(userId); toast('Report sent and user blocked', 'teal'); close(); go('#/'); return; }
        close(); toast('Thanks, our support team will review it', 'teal');
      };
    },
  });
}
void modeLabel; void STATUS_LABEL; void confirmDialog; void ratingInline; void notice;
