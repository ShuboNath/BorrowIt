import { esc, todayStr, fmtDate } from '../util.js';
import { icon } from '../icons.js';
import { me, all } from '../store.js';
import { visibleItems, user, distanceTo, isRangeFree, isVerified } from '../logic.js';
import { itemCard, empty, sheet, sheetHead } from '../ui.js';
import { refresh } from '../nav.js';
import { installBanner } from '../install.js';

const F = { q: '', cat: 'all', mode: 'all', sort: 'newest', dist: 0, from: '', to: '' };

function results() {
  const q = F.q.trim().toLowerCase();
  let list = visibleItems().filter((it) => {
    if (F.cat !== 'all' && it.category_id !== F.cat) return false;
    if (F.mode === 'free' && it.mode === 'rent') return false;
    if (F.mode === 'rent' && it.mode === 'borrow') return false;
    if (q && !(`${it.title} ${it.description} ${it.category_id}`.toLowerCase().includes(q))) return false;
    if (F.dist) { const d = distanceTo(it); if (d != null && d > F.dist) return false; }
    if (F.from && F.to && !isRangeFree(it.id, F.from, F.to)) return false;
    return true;
  });
  const price = (it) => (it.mode === 'borrow' ? 0 : Number(it.daily_price));
  if (F.sort === 'newest') list.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  if (F.sort === 'distance') list.sort((a, b) => (distanceTo(a) ?? 99) - (distanceTo(b) ?? 99));
  if (F.sort === 'price') list.sort((a, b) => price(a) - price(b) || (distanceTo(a) ?? 99) - (distanceTo(b) ?? 99));
  return list;
}
const activeFilters = () => (F.dist ? 1 : 0) + (F.from && F.to ? 1 : 0) + (F.sort !== 'newest' ? 1 : 0);

export const screen = {
  title: 'BorrowIt', tab: 'search',
  render() {
    const u = me();
    const cats = all('categories').slice().sort((a, b) => a.sort - b.sort);
    const list = results();
    const first = (u.display_name || '').split(' ')[0];
    const hero = !isVerified(u)
      ? `<div class="hero"><h2>Verify your ID to start</h2><p>Every member is verified, so you always know who you're dealing with.</p><a class="btn" href="#/verify">${icon('shieldCheck', 18)}Verify now</a></div>`
      : `<div class="row between"><div><h1>Hi ${esc(first)}</h1><p class="sub small">What do you need today?</p></div><a class="btn primary sm desktop-only" href="#/lend/new">${icon('plus', 16)}List an item</a></div>`;
    return {
      html: `<div class="page wide">
        ${hero}
        ${installBanner()}
        <form class="searchbar mt16" id="sf">${icon('search', 20)}<input id="q" type="search" placeholder="Search drills, cameras, calculators" value="${esc(F.q)}" enterkeyhint="search">
          <button type="button" class="iconbtn" id="filters" aria-label="Filters" style="color:var(--teal)">${icon('sliders', 20)}${activeFilters() ? `<span class="dot" style="border-color:#fff">${activeFilters()}</span>` : ''}</button></form>
        <div class="chips mt12">
          <button class="chip ${F.cat === 'all' ? 'on' : ''}" data-cat="all">${icon('grid', 16)}All</button>
          ${cats.map((c) => `<button class="chip ${F.cat === c.id ? 'on' : ''}" data-cat="${c.id}">${icon(c.icon, 16)}${esc(c.name)}</button>`).join('')}
          <span style="width:1px;background:var(--line-2);margin:4px 2px;flex:none"></span>
          <button class="chip ${F.mode === 'free' ? 'on' : ''}" data-mode="free">${icon('gift', 16)}Free</button>
          <button class="chip ${F.mode === 'rent' ? 'on' : ''}" data-mode="rent">${icon('dollar', 16)}Rent</button>
        </div>
        ${F.from && F.to ? `<div class="mt12"><span class="pill teal">${icon('calendar', 14)}Free ${fmtDate(F.from)} to ${fmtDate(F.to)}</span></div>` : ''}
        <div class="row between mt16"><h3>${F.q || F.cat !== 'all' || F.mode !== 'all' ? `${list.length} result${list.length === 1 ? '' : 's'}` : 'Near you'}</h3>
          <span class="tiny muted">${F.sort === 'newest' ? 'Newest first' : F.sort === 'distance' ? 'Closest first' : 'Lowest price first'}</span></div>
        <div class="mt12">${list.length ? `<div class="grid-items">${list.map((it) => itemCard(it, user(it.owner_id))).join('')}</div>`
          : empty('search', 'Nothing found', 'Try another word or remove some filters. You can also ask neighbours by listing what you need.', '<button class="btn soft" id="clear">Clear filters</button>')}</div>
      </div>`,
    };
  },
  bind(el) {
    const q = el.querySelector('#q');
    el.querySelector('#sf').onsubmit = (e) => { e.preventDefault(); F.q = q.value; q.blur(); refresh(); };
    let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { F.q = q.value; refresh(); }, 250); };
    el.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => { F.cat = b.dataset.cat; refresh(); });
    el.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { F.mode = F.mode === b.dataset.mode ? 'all' : b.dataset.mode; refresh(); });
    const clear = el.querySelector('#clear'); if (clear) clear.onclick = () => { Object.assign(F, { q: '', cat: 'all', mode: 'all', sort: 'newest', dist: 0, from: '', to: '' }); refresh(); };
    el.querySelector('#filters').onclick = () => openFilters();
  },
};

function openFilters() {
  const dists = [[0, 'Any'], [1, '1 km'], [2, '2 km'], [5, '5 km'], [10, '10 km']];
  sheet(`${sheetHead('Filters')}
    <div class="label">Sort by</div>
    <div class="seg mt8" id="sort">${[['newest', 'Newest'], ['distance', 'Distance'], ['price', 'Price']].map(([k, l]) => `<button data-v="${k}" class="${F.sort === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="label mt16">Distance from you</div>
    <div class="chips mt8" id="dist">${dists.map(([k, l]) => `<button class="chip ${F.dist === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="label mt16">Available between</div>
    <div class="grid2 mt8"><input class="input" type="date" id="ffrom" min="${todayStr()}" value="${F.from}"><input class="input" type="date" id="fto" min="${todayStr()}" value="${F.to}"></div>
    <div class="btn-row mt24"><button class="btn" id="reset">Reset</button><button class="btn primary" id="apply">Show results</button></div>`, {
    onMount: (s, close) => {
      let sort = F.sort, dist = F.dist;
      s.querySelectorAll('#sort button').forEach((b) => b.onclick = () => { sort = b.dataset.v; s.querySelectorAll('#sort button').forEach((x) => x.classList.toggle('on', x === b)); });
      s.querySelectorAll('#dist button').forEach((b) => b.onclick = () => { dist = Number(b.dataset.v); s.querySelectorAll('#dist button').forEach((x) => x.classList.toggle('on', x === b)); });
      s.querySelector('#reset').onclick = () => { Object.assign(F, { sort: 'newest', dist: 0, from: '', to: '' }); close(); refresh(); };
      s.querySelector('#apply').onclick = () => {
        let from = s.querySelector('#ffrom').value, to = s.querySelector('#fto').value;
        if (from && !to) to = from; if (to && !from) from = to;
        if (from && to && to < from) [from, to] = [to, from];
        Object.assign(F, { sort, dist, from, to }); close(); refresh();
      };
    },
  });
}
