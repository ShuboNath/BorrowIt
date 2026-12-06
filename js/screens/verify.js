import { esc, pickFile, sleep, fmtDate } from '../util.js';
import { icon } from '../icons.js';
import { me, all } from '../store.js';
import { completeVerification } from '../actions.js';
import { go } from '../nav.js';
import { notice, testLabel } from '../ui.js';

const DOCS = [
  { id: 'Driver\'s licence', ic: 'idcard', sub: 'Any Canadian province' },
  { id: 'Passport', ic: 'book', sub: 'Any country' },
  { id: 'Provincial ID card', ic: 'idcard', sub: 'Issued by your province' },
  { id: 'Permanent resident card', ic: 'idcard', sub: 'IRCC card' },
];
const CHECKS = ['Reading the document', 'Checking security features', 'Matching your selfie to the ID photo', 'Confirming the document is valid'];

let st = null;
function reset() { if (st) { st.idUrl && URL.revokeObjectURL(st.idUrl); st.selfieUrl && URL.revokeObjectURL(st.selfieUrl); } st = { step: 1, doc: null, idUrl: null, selfieUrl: null, checks: 0 }; }

function stepper() {
  const labels = ['Document', 'ID photo', 'Selfie', 'Confirm'];
  return `<div class="steps">${labels.map((l, i) => `<div class="s ${st.step > i + 1 ? 'done' : st.step === i + 1 ? 'cur' : ''}"><div class="b">${st.step > i + 1 ? icon('check', 14) : ''}</div>${l}</div>`).join('')}</div>`;
}

function body() {
  if (st.step === 1) return `
    <h2>Which document will you use?</h2>
    <p class="sub small mt4">Choose a government-issued photo ID.</p>
    <div class="list mt16">${DOCS.map((d) => `<div class="li" data-doc="${esc(d.id)}">${icon(d.ic, 24)}<div class="grow"><div class="semi">${esc(d.id)}</div><div class="tiny muted">${esc(d.sub)}</div></div>${icon('right', 20, 'chev')}</div>`).join('')}</div>`;
  if (st.step === 2) return `
    <h2>Photo of your ${esc(st.doc.toLowerCase())}</h2>
    <p class="sub small mt4">Place it on a flat surface with good light. All four corners should be visible.</p>
    <div class="capture mt16" id="cap-id">
      ${st.idUrl ? `<div class="preview"><img src="${st.idUrl}" alt="ID photo"></div><span class="semi small">Tap to retake</span>` : `${icon('idcard', 48)}<div class="semi">Take a photo of the front</div><div class="tiny muted">Opens the camera on a phone</div>`}
    </div>
    <button class="btn primary block mt16" id="next" ${st.idUrl ? '' : 'disabled'}>Continue</button>`;
  if (st.step === 3) return `
    <h2>Take a selfie</h2>
    <p class="sub small mt4">We compare it with the photo on your ID. Look straight at the camera.</p>
    <div class="capture mt16" id="cap-selfie">
      ${st.selfieUrl ? `<div class="preview face"><img src="${st.selfieUrl}" alt="Selfie"></div><span class="semi small">Tap to retake</span>` : `${icon('selfie', 48)}<div class="semi">Take a selfie</div><div class="tiny muted">Uses the front camera on a phone</div>`}
    </div>
    <button class="btn primary block mt16" id="next" ${st.selfieUrl ? '' : 'disabled'}>Continue</button>`;
  if (st.step === 4) return `
    <h2>Check and submit</h2>
    <div class="grid2 mt16">
      <div><div class="label">ID</div><div class="thumb r mt4" style="aspect-ratio:4/3;width:100%"><img src="${st.idUrl}" alt=""></div></div>
      <div><div class="label">Selfie</div><div class="thumb r mt4" style="aspect-ratio:4/3;width:100%"><img src="${st.selfieUrl}" alt=""></div></div>
    </div>
    <div class="mt16">${notice('teal', 'lock', '<b>Your photos are not stored.</b> Only the result of the check is saved to your profile. The images are deleted from this device after the check.')}</div>
    <label class="check small mt16"><input type="checkbox" id="consent"><span>I confirm this is my own valid ID and I agree to the identity check.</span></label>
    <button class="btn primary block mt16" id="submit">${icon('shieldCheck', 18)}Verify my identity</button>`;
  if (st.step === 5) return `
    <div class="center"><div class="scan"><div class="spin"></div>${icon('shield', 44)}</div><h2>Verifying your identity</h2><p class="sub small mt4">This takes a few seconds.</p></div>
    <div class="card flat mt16">${CHECKS.map((c, i) => `<div class="vcheck ${st.checks > i ? 'done' : ''}">${st.checks > i ? icon('checkCircle', 20) : st.checks === i ? '<span class="scan" style="width:20px;height:20px;margin:0"><span class="spin" style="border-width:3px"></span></span>' : icon('clock', 20)}${c}</div>`).join('')}</div>`;
  return `
    <div class="center"><div class="empty" style="padding:10px"><div class="ic-wrap" style="width:96px;height:96px">${icon('shieldCheck', 52)}</div></div>
    <h1>You're verified</h1><p class="sub mt8">Everyone you deal with will see the ID verified badge on your profile and listings.</p></div>
    <div class="col mt24"><a class="btn primary block" href="#/">${icon('search', 18)}Find something to borrow</a><a class="btn block" href="#/lend/new">${icon('plus', 18)}List an item</a></div>`;
}

export const screen = {
  title: 'Verify your identity', back: '#/profile', live: false, tab: 'profile',
  render(params) {
    const u = me();
    if (u.id_status === 'verified' && !(st && st.step === 6)) {
      const c = all('identity_checks').filter((x) => x.user_id === u.id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
      return { title: 'Identity', html: `<div class="page"><div class="card center"><div class="empty" style="padding:10px"><div class="ic-wrap">${icon('shieldCheck', 34)}</div></div>
        <h2>Your identity is verified</h2><p class="sub small mt8">${c ? `${esc(c.document_type)} checked on ${fmtDate(c.created_at, { year: true })} by ${esc(c.provider)}.` : ''} Only the result is stored, never your ID images.</p></div></div>` };
    }
    if (!st || params.query.restart || (st.step === 6 && u.id_status !== 'verified')) reset();
    const welcome = params.query.welcome && st.step === 1;
    return {
      title: 'Verify your identity',
      html: `<div class="page">
        ${welcome ? `<div class="hero" id="vwelcome"><h2>Welcome, ${esc(u.display_name.split(' ')[0])}</h2><p>Every BorrowIt member verifies a government ID before lending, borrowing or chatting. It takes about a minute.</p></div>` : ''}
        <div id="vsteps" class="mt8">${st.step <= 4 ? stepper() : ''}</div>
        <div class="card mt16" id="vbody">${body()}</div>
        <div class="center mt16" id="vlabel">${testLabel('Demo: use a sample card, never a real ID')}</div>
        ${welcome ? '<div class="center mt8" id="vskip"><a class="btn ghost sm" href="#/">Skip for now</a></div>' : ''}
      </div>`,
    };
  },
  bind(el) {
    const u = me();
    if (u.id_status === 'verified' && !(st && st.step === 6)) return;
    const redraw = () => {
      const v = el.querySelector('#vbody'); if (!v) return;
      v.innerHTML = body();
      el.querySelector('#vsteps').innerHTML = st.step <= 4 ? stepper() : '';
      const hide = (id, cond) => { const x = el.querySelector(id); if (x) x.style.display = cond ? 'none' : ''; };
      hide('#vwelcome', st.step > 1); hide('#vskip', st.step > 1); hide('#vlabel', st.step > 4);
      wire();
    };
    const wire = () => {
      el.querySelectorAll('[data-doc]').forEach((d) => d.onclick = () => { st.doc = d.dataset.doc; st.step = 2; redraw(); });
      const capId = el.querySelector('#cap-id');
      if (capId) capId.onclick = async () => { const [f] = await pickFile({ capture: 'environment' }); if (f) { st.idUrl && URL.revokeObjectURL(st.idUrl); st.idUrl = URL.createObjectURL(f); redraw(); } };
      const capS = el.querySelector('#cap-selfie');
      if (capS) capS.onclick = async () => { const [f] = await pickFile({ capture: 'user' }); if (f) { st.selfieUrl && URL.revokeObjectURL(st.selfieUrl); st.selfieUrl = URL.createObjectURL(f); redraw(); } };
      const next = el.querySelector('#next');
      if (next) next.onclick = () => { st.step++; redraw(); window.scrollTo(0, 0); };
      const sub = el.querySelector('#submit');
      if (sub) sub.onclick = async () => {
        if (!el.querySelector('#consent').checked) { el.querySelector('#consent').parentElement.classList.add('err-text'); return; }
        st.step = 5; st.checks = 0; redraw();
        for (let i = 0; i < CHECKS.length; i++) { await sleep(900); st.checks = i + 1; redraw(); }
        await sleep(400);
        await completeVerification(st.doc);
        URL.revokeObjectURL(st.idUrl); URL.revokeObjectURL(st.selfieUrl); st.idUrl = st.selfieUrl = null; // images discarded
        st.step = 6; redraw();
      };
    };
    wire();
  },
};
export { go };
