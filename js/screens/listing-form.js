import { esc, money, todayStr, addDays, compressImage, pickFile } from '../util.js';
import { icon, ICON_NAMES } from '../icons.js';
import { me, all, photoUrl, uploadPhoto } from '../store.js';
import { item, category, requiredDeposit, isVerified, hasBank, itemPhotos, DEPOSIT_TIERS } from '../logic.js';
import { notice, toast, empty } from '../ui.js';
import { saveItem } from '../actions.js';
import { go } from '../nav.js';

let f = null; let forId = undefined;
const ICON_GUESS = [[/camera|dslr|lens/i, 'camera'], [/projector/i, 'projector'], [/laptop|macbook/i, 'laptop'], [/speaker/i, 'speaker'], [/headphone|earbud/i, 'headphones'],
  [/adapter|charger|plug/i, 'plug'], [/drill/i, 'drill'], [/ladder/i, 'ladder'], [/tent|camping|hiking/i, 'tent'], [/shovel|snow/i, 'shovel'], [/calculator/i, 'calculator'],
  [/book|textbook|novel/i, 'book'], [/suit|dress|jacket|shirt|tie/i, 'shirt'], [/dolly|moving|cart/i, 'dolly'], [/lab|goggle|chem/i, 'flask'], [/ruler|drawing|compass/i, 'ruler'],
  [/game|console|switch|playstation|xbox/i, 'gamepad'], [/bike|bicycle/i, 'bike'], [/monitor|screen|tv/i, 'monitor']];

function blank() {
  const u = me();
  return { id: null, title: '', category_id: 'tools', description: '', declared_value: '', mode: 'borrow', daily_price: '', free_days_max: 1, deposit_required: false, deposit: 0,
    late_fee: 0, min_days: 1, max_days: 7, available_from: todayStr(), available_to: addDays(todayStr(), 90), radius_km: 5, pickup_area: (u.area || '').split(',').slice(1).join(',').trim() || u.area || '',
    rules: '', checklist: templ('tools'), photos: [], icon: 'tool' };
}
function templ(cat) { const c = category(cat); return (c ? c.checklist_template : []).map((label, i) => ({ key: `c${i + 1}`, label, photo: true })); }
function fromItem(it) {
  return { ...it, declared_value: it.declared_value, daily_price: it.daily_price || '', checklist: (it.checklist && it.checklist.length ? it.checklist : templ(it.category_id)).map((c) => ({ photo: true, ...c })), photos: itemPhotos(it.id).map((p) => p.path) };
}

function depositInfo() {
  const r = requiredDeposit(f.category_id, f.declared_value);
  const cat = category(f.category_id);
  if (r.required) {
    if (!f.deposit_required || Number(f.deposit) < r.amount) { f.deposit_required = true; f.deposit = Math.max(Number(f.deposit) || 0, r.amount); }
    return notice('amber', 'shield', `<b>Deposit required: at least ${money(r.amount)}</b><br>Items worth ${money(r.threshold)} or more in ${esc(cat.name)} need a deposit (${esc(r.tier.label)}). You can set a higher amount.`);
  }
  return `<p class="tiny muted">${esc(cat ? cat.name : '')} items under ${money(r.threshold)} don't need a deposit. You can still ask for one.</p>`;
}

function formHtml() {
  const cats = all('categories').slice().sort((a, b) => a.sort - b.sort);
  const r = requiredDeposit(f.category_id, f.declared_value);
  const dep = depositInfo();
  const rent = f.mode !== 'borrow';
  const radiusOpts = [1, 2, 5, 10];
  const custom = !radiusOpts.includes(Number(f.radius_km));
  return `
  <div class="card"><h3>Photos</h3><p class="tiny muted mt4">Add a few clear photos. The first one is the cover.</p>
    <div class="photo-grid mt12">${f.photos.map((p, i) => `<div class="ph"><img src="${esc(photoUrl(p))}" alt="">${i === 0 ? '<span class="pill solid sm cover">Cover</span>' : `<button type="button" class="pill gray sm cover" data-cover="${i}" style="border:0;cursor:pointer">Make cover</button>`}<button type="button" class="x" data-rm="${i}" aria-label="Remove">${icon('x', 16)}</button></div>`).join('')}
      <button type="button" class="add" id="addph">${icon('camera', 24)}Add photos</button></div></div>

  <div class="card"><h3>What are you lending?</h3>
    <div class="field mt12"><label for="title">Title</label><input class="input" id="title" maxlength="60" placeholder="Cordless drill with bits" value="${esc(f.title)}"></div>
    <div class="field"><label>Category</label><div class="chips">${cats.map((c) => `<button type="button" class="chip ${f.category_id === c.id ? 'on' : ''}" data-cat="${c.id}">${icon(c.icon, 16)}${esc(c.name)}</button>`).join('')}</div></div>
    <div class="field"><label for="desc">Description</label><textarea class="input" id="desc" placeholder="Brand, model, what's included, any wear">${esc(f.description)}</textarea></div>
    <div class="field" style="margin:0"><label for="value">Declared value</label><div class="input-wrap"><span class="prefix">$</span><input class="input" id="value" type="number" min="0" step="1" inputmode="numeric" placeholder="What it would cost to replace" value="${esc(f.declared_value)}"></div><span class="hint">Used to set the deposit tier and in case of disputes.</span></div>
  </div>

  <div class="card"><h3>Borrow or rent?</h3>
    <div class="seg mt12" id="mode">${[['borrow', 'Free borrow'], ['rent', 'Rent'], ['both', 'Both']].map(([k, l]) => `<button type="button" data-mode="${k}" class="${f.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="tiny muted mt8">${f.mode === 'borrow' ? 'Neighbours borrow it for free. No money changes hands, except an optional deposit hold.' : f.mode === 'rent' ? 'You earn a daily price. BorrowIt keeps a 10% commission.' : 'Free for short borrows, paid for longer ones.'}</p>
    ${rent ? `<div class="grid2 mt12">
      <div class="field"><label for="price">Price per day</label><div class="input-wrap"><span class="prefix">$</span><input class="input" id="price" type="number" min="1" step="1" inputmode="numeric" value="${esc(f.daily_price)}" placeholder="8"></div></div>
      <div class="field"><label for="late">Late fee per day</label><div class="input-wrap"><span class="prefix">$</span><input class="input" id="late" type="number" min="0" step="1" inputmode="numeric" value="${esc(f.late_fee)}"></div></div></div>` : ''}
    ${f.mode === 'both' ? `<div class="field"><label for="freedays">Free for up to</label><select class="input" id="freedays">${[1, 2, 3, 5, 7].map((n) => `<option value="${n}" ${Number(f.free_days_max) === n ? 'selected' : ''}>${n} day${n > 1 ? 's' : ''}, then paid</option>`).join('')}</select></div>` : ''}
    ${rent && !hasBank() ? notice('amber', 'bank', `<b>Add a bank account</b> to receive payouts. <a href="#/payments?add=bank&back=${encodeURIComponent(location.hash)}">Add it now</a>`) : ''}
  </div>

  <div class="card"><div class="row between"><h3>Security deposit</h3>
      <label class="switch"><input type="checkbox" id="depon" ${f.deposit_required ? 'checked' : ''} ${r.required ? 'disabled' : ''}><span></span></label></div>
    <div class="mt8">${dep}</div>
    ${f.deposit_required ? `<div class="field mt12" style="margin:0"><label for="dep">Deposit amount</label><div class="input-wrap"><span class="prefix">$</span><input class="input" id="dep" type="number" min="${r.required ? r.amount : 10}" step="10" inputmode="numeric" value="${esc(f.deposit)}"></div>
      <span class="hint">Held on the borrower's card at handover, released after the return checklist.</span></div>` : ''}
    <details class="mt12"><summary class="tiny semi" style="cursor:pointer;color:var(--teal)">How deposit tiers work</summary><div class="small mt8">${DEPOSIT_TIERS.slice().reverse().map((t) => `<div class="kv"><span>${esc(t.label)}</span><b>${money(t.amount)}</b></div>`).join('')}<p class="tiny muted mt4">Thresholds: ${all('categories').map((c) => `${esc(c.name)} ${money(c.deposit_threshold)}`).join(', ')}.</p></div></details>
  </div>

  <div class="card"><h3>Conditions</h3>
    <div class="grid2 mt12">
      <div class="field"><label for="mind">Minimum days</label><input class="input" id="mind" type="number" min="1" max="30" value="${esc(f.min_days)}"></div>
      <div class="field"><label for="maxd">Maximum days</label><input class="input" id="maxd" type="number" min="1" max="60" value="${esc(f.max_days)}"></div>
      <div class="field"><label for="afrom">Available from</label><input class="input" id="afrom" type="date" value="${esc(f.available_from)}"></div>
      <div class="field"><label for="ato">Available until</label><input class="input" id="ato" type="date" value="${esc(f.available_to)}"></div>
    </div>
    <div class="field"><label for="pickup">Pickup area</label><input class="input" id="pickup" placeholder="Near Guy-Concordia metro" value="${esc(f.pickup_area)}"><span class="hint">Shown to borrowers. Share the exact address in chat.</span></div>
    <div class="field"><label>Who can see it</label><div class="chips">${radiusOpts.map((k) => `<button type="button" class="chip ${Number(f.radius_km) === k ? 'on' : ''}" data-radius="${k}">Within ${k} km</button>`).join('')}<button type="button" class="chip ${custom ? 'on' : ''}" data-radius="custom">Custom</button></div>
      ${custom ? `<div class="input-wrap mt8" style="max-width:180px"><input class="input" id="radius" type="number" min="1" max="50" value="${esc(f.radius_km)}" style="padding-left:14px"></div>` : ''}</div>
    <div class="field" style="margin:0"><label for="rules">Your rules (optional)</label><textarea class="input" id="rules" placeholder="Indoor use only. Please return it clean.">${esc(f.rules)}</textarea></div>
  </div>

  <div class="card"><div class="row between"><h3>Handover checklist</h3><button type="button" class="btn ghost sm" id="tmpl">${icon('refresh', 15)}Use template</button></div>
    <p class="tiny muted mt4">These are checked with photos at pickup and return. Make them specific to your item.</p>
    <div class="col mt12" id="cklist">${f.checklist.map((c, i) => `<div class="row gap6"><span class="pill teal sm" style="min-width:26px;justify-content:center">${i + 1}</span>
      <input class="input" id="ck-${i}" data-ck="${i}" value="${esc(c.label)}" placeholder="What to check" style="height:40px">
      <button type="button" class="iconbtn" data-ckphoto="${i}" title="${c.photo !== false ? 'Photo required' : 'No photo needed'}" style="color:${c.photo !== false ? 'var(--teal)' : 'var(--ink-3)'}">${icon(c.photo !== false ? 'camera' : 'eyeOff', 20)}</button>
      <button type="button" class="iconbtn" data-ckdel="${i}" aria-label="Remove">${icon('trash', 18)}</button></div>`).join('')}</div>
    <button type="button" class="btn soft sm mt12" id="ckadd">${icon('plus', 16)}Add a check</button>
  </div>
  <div class="sticky-cta"><button class="btn primary block" id="save" style="height:52px">${icon('check', 18)}${f.id ? 'Save changes' : 'Publish listing'}</button></div>`;
}

function readInputs(el) {
  const v = (id) => { const x = el.querySelector('#' + id); return x ? x.value : undefined; };
  const set = (k, id, num) => { const x = v(id); if (x !== undefined) f[k] = num ? (x === '' ? '' : Number(x)) : x; };
  set('title', 'title'); set('description', 'desc'); set('declared_value', 'value', true); set('daily_price', 'price', true); set('late_fee', 'late', true);
  set('free_days_max', 'freedays', true); set('deposit', 'dep', true); set('min_days', 'mind', true); set('max_days', 'maxd', true);
  set('available_from', 'afrom'); set('available_to', 'ato'); set('pickup_area', 'pickup'); set('rules', 'rules'); set('radius_km', 'radius', true);
  el.querySelectorAll('[data-ck]').forEach((x) => { f.checklist[Number(x.dataset.ck)].label = x.value; });
}

export const screen = {
  title: 'List an item', back: '#/lend', tab: 'lend', live: false,
  render({ id }) {
    const u = me();
    if (!isVerified(u)) return { title: 'List an item', html: `<div class="page"><div class="card">${empty('shield', 'Verify your ID first', 'Every lender is verified so borrowers can trust them. It takes about a minute.', '<a class="btn primary" href="#/verify">Verify now</a>')}</div></div>` };
    if (id) { const it = item(id); if (!it || it.owner_id !== u.id) return { html: `<div class="page">${empty('box', 'Listing not found', '')}</div>` }; if (forId !== id) { f = fromItem(it); forId = id; } }
    else if (forId !== null || !f) { f = blank(); forId = null; }
    return { title: id ? 'Edit listing' : 'List an item', html: `<div class="page"><form id="lf" onsubmit="return false">${formHtml()}</form></div>` };
  },
  bind(el, { id }) {
    const form = el.querySelector('#lf'); if (!form) return;
    const draw = () => { readInputs(el); form.innerHTML = formHtml(); wire(); };
    const wire = () => {
      el.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => {
        readInputs(el);
        const untouched = JSON.stringify(f.checklist.map((c) => c.label)) === JSON.stringify(templ(f.category_id).map((c) => c.label));
        f.category_id = b.dataset.cat; if (untouched || !f.checklist.length) f.checklist = templ(f.category_id);
        form.innerHTML = formHtml(); wire();
      });
      el.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { readInputs(el); f.mode = b.dataset.mode; form.innerHTML = formHtml(); wire(); });
      el.querySelectorAll('[data-radius]').forEach((b) => b.onclick = () => { readInputs(el); f.radius_km = b.dataset.radius === 'custom' ? 15 : Number(b.dataset.radius); form.innerHTML = formHtml(); wire(); });
      const value = el.querySelector('#value'); if (value) value.onchange = draw;
      const depon = el.querySelector('#depon'); if (depon) depon.onchange = () => { readInputs(el); f.deposit_required = depon.checked; if (f.deposit_required && !f.deposit) f.deposit = 50; form.innerHTML = formHtml(); wire(); };
      el.querySelector('#tmpl').onclick = () => { readInputs(el); f.checklist = templ(f.category_id); form.innerHTML = formHtml(); wire(); };
      el.querySelector('#ckadd').onclick = () => { readInputs(el); f.checklist.push({ key: `c${Date.now().toString(36)}`, label: '', photo: true }); form.innerHTML = formHtml(); wire(); const last = el.querySelector(`#ck-${f.checklist.length - 1}`); last && last.focus(); };
      el.querySelectorAll('[data-ckdel]').forEach((b) => b.onclick = () => { readInputs(el); f.checklist.splice(Number(b.dataset.ckdel), 1); form.innerHTML = formHtml(); wire(); });
      el.querySelectorAll('[data-ckphoto]').forEach((b) => b.onclick = () => { readInputs(el); const c = f.checklist[Number(b.dataset.ckphoto)]; c.photo = c.photo === false; form.innerHTML = formHtml(); wire(); });
      el.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { readInputs(el); f.photos.splice(Number(b.dataset.rm), 1); form.innerHTML = formHtml(); wire(); });
      el.querySelectorAll('[data-cover]').forEach((b) => b.onclick = () => { readInputs(el); const [p] = f.photos.splice(Number(b.dataset.cover), 1); f.photos.unshift(p); form.innerHTML = formHtml(); wire(); });
      el.querySelector('#addph').onclick = async () => {
        const files = await pickFile({ multiple: true });
        if (!files.length) return;
        readInputs(el);
        for (const file of files.slice(0, 8)) {
          try { const blob = await compressImage(file, 1400, 0.78); f.photos.push(await uploadPhoto(blob, 'items')); } catch (e) { toast(`Could not add a photo: ${e.message}`, 'red'); }
        }
        form.innerHTML = formHtml(); wire();
      };
      el.querySelector('#save').onclick = save;
    };
    const save = async () => {
      readInputs(el);
      const err = (m, sel) => { toast(m, 'red'); const x = sel && el.querySelector(sel); if (x) { x.classList.add('err'); x.focus(); } };
      if (f.title.trim().length < 3) return err('Add a title', '#title');
      if (f.description.trim().length < 10) return err('Add a short description', '#desc');
      if (!(Number(f.declared_value) > 0)) return err('Add the declared value', '#value');
      if (f.mode !== 'borrow' && !(Number(f.daily_price) > 0)) return err('Add a price per day', '#price');
      if (f.mode !== 'borrow' && !hasBank()) return err('Add a bank account to rent out items');
      const req = requiredDeposit(f.category_id, f.declared_value);
      if (req.required && Number(f.deposit) < req.amount) return err(`The deposit must be at least ${money(req.amount)}`, '#dep');
      if (Number(f.min_days) < 1 || Number(f.max_days) < Number(f.min_days)) return err('Check the minimum and maximum days', '#maxd');
      if (f.available_to && f.available_from && f.available_to < f.available_from) return err('Check the availability dates', '#ato');
      const checklist = f.checklist.filter((c) => c.label.trim()).map((c, i) => ({ key: c.key || `c${i + 1}`, label: c.label.trim(), photo: c.photo !== false }));
      if (!checklist.length) return err('Add at least one checklist item');
      const u = me();
      const guess = (ICON_GUESS.find(([re]) => re.test(f.title)) || [])[1] || (category(f.category_id) || {}).icon || 'box';
      const row = {
        id: f.id || undefined, title: f.title.trim(), category_id: f.category_id, description: f.description.trim(), declared_value: Number(f.declared_value), mode: f.mode,
        daily_price: f.mode === 'borrow' ? 0 : Number(f.daily_price), free_days_max: f.mode === 'both' ? Number(f.free_days_max) : 0,
        deposit_required: !!f.deposit_required, deposit: f.deposit_required ? Number(f.deposit) : 0, late_fee: f.mode === 'borrow' ? 0 : Number(f.late_fee || 0),
        min_days: Number(f.min_days), max_days: Number(f.max_days), available_from: f.available_from || null, available_to: f.available_to || null,
        radius_km: Number(f.radius_km) || 5, pickup_area: f.pickup_area.trim(), lat: f.lat ?? u.lat, lng: f.lng ?? u.lng, rules: f.rules.trim(), checklist,
        icon: ICON_NAMES.includes(f.icon) && f.id ? f.icon : guess,
      };
      if (!row.id) delete row.id;
      const btn = el.querySelector('#save'); btn.disabled = true;
      try {
        const newId = await saveItem(row, f.photos);
        toast(id ? 'Listing updated' : 'Your item is live', 'teal');
        forId = undefined; f = null;
        go(`#/item/${newId}`, { replace: true });
      } catch (e) { btn.disabled = false; toast(e.message, 'red'); }
    };
    wire();
  },
};
