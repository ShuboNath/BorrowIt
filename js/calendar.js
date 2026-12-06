import { dateStr, todayStr, addDays } from './util.js';
import { icon } from './icons.js';
import { blockingBookings } from './logic.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function bookedDays(itemId, exceptId) {
  const set = new Set();
  blockingBookings(itemId, exceptId).forEach((b) => { for (let d = b.start_date; d <= b.end_date; d = addDays(d, 1)) set.add(d); });
  return set;
}

// opts: { itemId, month: Date (first day), start, end, min, max, selectable }
export function calendarHtml(opts) {
  const m = opts.month; const y = m.getFullYear(), mo = m.getMonth();
  const first = new Date(y, mo, 1); const days = new Date(y, mo + 1, 0).getDate();
  const booked = opts.booked || bookedDays(opts.itemId);
  const today = todayStr();
  let cells = '';
  for (let i = 0; i < first.getDay(); i++) cells += '<span></span>';
  for (let d = 1; d <= days; d++) {
    const ds = dateStr(new Date(y, mo, d));
    const na = ds < today || (opts.min && ds < opts.min) || (opts.max && ds > opts.max);
    const isB = booked.has(ds);
    let cls = 'd';
    if (na) cls += ' na'; else if (isB) cls += ' booked';
    if (ds === today) cls += ' today';
    if (opts.start && (ds === opts.start || ds === opts.end)) cls += ' sel';
    else if (opts.start && opts.end && ds > opts.start && ds < opts.end) cls += ' in';
    cells += `<button type="button" class="${cls}" data-day="${ds}" ${na || isB ? 'tabindex="-1"' : ''}>${d}</button>`;
  }
  return `<div class="cal">
    <div class="head"><button type="button" class="iconbtn" data-cal="-1" aria-label="Previous month">${icon('back', 20)}</button><b>${MONTHS[mo]} ${y}</b><button type="button" class="iconbtn" data-cal="1" aria-label="Next month">${icon('right', 20)}</button></div>
    <div class="grid">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => `<span class="dow">${x}</span>`).join('')}${cells}</div>
    <div class="legend"><span><i style="background:var(--teal)"></i>Selected</span><span><i style="background:#F3E3E3"></i>Booked</span><span><i style="box-shadow:inset 0 0 0 1.5px var(--teal)"></i>Today</span></div>
  </div>`;
}

export function bindCalendar(container, state, onChange) {
  container.querySelectorAll('[data-cal]').forEach((b) => b.onclick = () => {
    state.month = new Date(state.month.getFullYear(), state.month.getMonth() + Number(b.dataset.cal), 1); onChange();
  });
  if (!state.selectable) return;
  container.querySelectorAll('[data-day]').forEach((b) => b.onclick = () => {
    if (b.classList.contains('na') || b.classList.contains('booked')) return;
    const d = b.dataset.day;
    if (state.picking && state.start && d >= state.start) { state.end = d; state.picking = false; }
    else { state.start = d; state.end = d; state.picking = true; }
    onChange(true);
  });
}
