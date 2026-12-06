import { esc, money, fmtDate, daysBetweenInclusive, plural } from '../util.js';
import { icon } from '../icons.js';
import { me, all } from '../store.js';
import { item, user, itemDeposit, bookingCost, rangeProblem, isVerified, hasCard } from '../logic.js';
import { avatar, verifiedBadge, notice, itemThumb, toast, empty } from '../ui.js';
import { calendarHtml, bindCalendar } from '../calendar.js';
import { requestBooking } from '../actions.js';
import { go } from '../nav.js';
import { CONFIG } from '../config.js';

const st = { itemId: null, mode: 'rent', start: null, end: null, month: null, picking: false, selectable: true };

function summary(it) {
  const mode = it.mode === 'both' ? st.mode : it.mode;
  if (!st.start || !st.end) return `<p class="small muted">Pick your dates on the calendar to see the total.</p>`;
  const days = daysBetweenInclusive(st.start, st.end);
  const c = bookingCost(it, mode, days);
  const problem = rangeProblem(it, st.start, st.end, mode);
  return `
    <div class="kv"><span>Dates</span><b>${fmtDate(st.start)} to ${fmtDate(st.end)}</b></div>
    <div class="kv"><span>${mode === 'rent' ? `${plural(days, 'day')} x ${money(it.daily_price)}` : `${plural(days, 'day')}, free borrow`}</span><b>${mode === 'rent' ? money(c.rent) : '$0'}</b></div>
    ${c.deposit ? `<div class="kv"><span>Deposit hold (refundable)</span><b style="color:var(--orange-d)">${money(c.deposit)}</b></div>` : ''}
    <div class="kv total"><span>Charged at handover</span><span>${money(c.rent)}</span></div>
    ${c.deposit ? `<div class="deposit-box mt12 small">${icon('shield', 16)} <b>${money(c.deposit)} deposit</b> is held on your card at handover and released after the return checklist is complete.</div>` : ''}
    ${problem ? `<div class="notice red mt12">${icon('alert', 18)}<div>${esc(problem)}</div></div>` : ''}
    <p class="tiny muted mt12">Nothing is charged now. The owner approves first, then you meet and swap codes.</p>`;
}

export const screen = {
  title: 'Request', back: true, tab: 'search', live: true,
  render({ id }) {
    const it = item(id); const u = me();
    if (!it || it.status !== 'active') return { html: `<div class="page">${empty('box', 'Item not available', 'It may have been paused or removed.')}</div>` };
    if (it.owner_id === u.id) return { redirect: `#/item/${id}` };
    if (st.itemId !== id) Object.assign(st, { itemId: id, mode: it.mode === 'borrow' ? 'borrow' : it.mode === 'both' ? 'borrow' : 'rent', start: null, end: null, picking: false, month: (() => { const d = new Date(); d.setDate(1); return d; })() });
    const owner = user(it.owner_id);
    const mode = it.mode === 'both' ? st.mode : it.mode;
    const needsMoney = mode === 'rent' || itemDeposit(it) > 0;
    const dup = all('bookings').find((b) => b.item_id === it.id && b.borrower_id === u.id && ['requested'].includes(b.status));
    const gates = [];
    if (!isVerified(u)) gates.push(notice('amber', 'shield', `<b>Verify your ID first.</b> Owners only lend to verified members. <a href="#/verify">Verify now</a>`));
    if (needsMoney && !hasCard()) gates.push(notice('amber', 'card', `<b>Add a card.</b> It is needed for the ${mode === 'rent' ? 'rent and ' : ''}deposit hold. <a href="#/payments?add=card&back=${encodeURIComponent('#/request/' + it.id)}">Add a card</a>`));
    if (dup) gates.push(notice('blue', 'info', `You already have an open request for this item. <a href="#/booking/${dup.id}">View it</a>`));
    return {
      title: 'Request',
      html: `<div class="page">
        <div class="card row">${itemThumb(it, 'r', 30).replace('class="thumb r"', 'class="thumb r" style="width:64px;height:64px"')}
          <div class="grow"><div class="semi">${esc(it.title)}</div><div class="row gap6 small">${avatar(owner, 'sm')}<span>${esc(owner.display_name)}</span>${verifiedBadge(owner, '')}</div></div></div>
        ${gates.length ? `<div class="col mt12">${gates.join('')}</div>` : ''}
        ${it.mode === 'both' ? `<div class="card"><h3>How do you want it?</h3>
          <div class="seg mt12" id="mode"><button data-m="borrow" class="${st.mode === 'borrow' ? 'on' : ''}">Borrow free</button><button data-m="rent" class="${st.mode === 'rent' ? 'on' : ''}">Rent ${money(it.daily_price)}/day</button></div>
          <p class="tiny muted mt8">Free for up to ${plural(Number(it.free_days_max), 'day')}. Choose Rent for longer.</p></div>` : ''}
        <div class="card"><h3>Choose your dates</h3><p class="tiny muted mt4">Tap the first day, then the last day. ${it.min_days > 1 ? `Minimum ${it.min_days} days.` : ''} Maximum ${it.max_days} days.</p>
          <div class="mt12" id="cal">${calendarHtml({ itemId: it.id, month: st.month, start: st.start, end: st.end, min: it.available_from, max: it.available_to })}</div></div>
        <div class="card"><h3>Summary</h3><div class="mt8" id="sum">${summary(it)}</div></div>
        <div class="card"><div class="field" style="margin:0"><label for="note">Message to ${esc(owner.display_name.split(' ')[0])} (optional)</label>
          <textarea class="input" id="note" placeholder="Hi, I need it for a weekend project. I can pick it up Friday after 6 PM."></textarea></div></div>
        <div class="sticky-cta"><button class="btn primary block" id="send" style="height:52px">${icon('send', 18)}Send request</button></div>
        <p class="center tiny muted mt8">Owners usually reply within a few hours. Commission on rentals: ${Math.round(CONFIG.COMMISSION_RATE * 100)}%, paid by the owner.</p>
      </div>`,
    };
  },
  bind(el, { id }) {
    const it = item(id); if (!it || it.owner_id === me().id) return;
    const calEl = el.querySelector('#cal'); const sum = el.querySelector('#sum');
    const draw = () => {
      calEl.innerHTML = calendarHtml({ itemId: it.id, month: st.month, start: st.start, end: st.end, min: it.available_from, max: it.available_to });
      bindCalendar(calEl, st, draw); sum.innerHTML = summary(it);
    };
    bindCalendar(calEl, st, draw);
    el.querySelectorAll('#mode button').forEach((b) => b.onclick = () => { st.mode = b.dataset.m; el.querySelectorAll('#mode button').forEach((x) => x.classList.toggle('on', x === b)); sum.innerHTML = summary(it); });
    el.querySelector('#send').onclick = async () => {
      const u = me(); const mode = it.mode === 'both' ? st.mode : it.mode;
      if (!isVerified(u)) { toast('Verify your ID first', 'amber'); return go('#/verify'); }
      if ((mode === 'rent' || itemDeposit(it) > 0) && !hasCard()) { toast('Add a card first', 'amber'); return go(`#/payments?add=card&back=${encodeURIComponent('#/request/' + it.id)}`); }
      if (all('bookings').some((b) => b.item_id === it.id && b.borrower_id === u.id && b.status === 'requested')) { toast('You already have an open request for this item', 'amber'); return; }
      const problem = rangeProblem(it, st.start, st.end, mode);
      if (problem) { toast(problem, 'red'); return; }
      const btn = el.querySelector('#send'); btn.disabled = true;
      try {
        const b = await requestBooking(it, { mode, start: st.start, end: st.end, note: el.querySelector('#note').value.trim() });
        st.itemId = null;
        toast(`Request sent to ${user(it.owner_id).display_name}`, 'teal');
        go(`#/booking/${b.id}`, { replace: true });
      } catch (e) { btn.disabled = false; toast(e.message, 'red'); }
    };
  },
};
