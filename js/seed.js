// Sample data for BorrowIt. Used by the local demo mode and by tools/gen-seed-sql.mjs
// to produce the SQL seed, so both always match.
// Date markers: {d:n} = today + n days (date), {t:h} = now + h hours (timestamp),
// {due:n} = (today + n days) at the due hour.

const U = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const I = (n) => `00000000-0000-4000-9000-0000000001${String(n).padStart(2, '0')}`;
const B = (n) => `00000000-0000-4000-a000-0000000002${String(n).padStart(2, '0')}`;
const C = (n) => `00000000-0000-4000-b000-0000000003${String(n).padStart(2, '0')}`;
const X = (n) => `00000000-0000-4000-b000-0000000004${String(n).padStart(2, '0')}`;
let seq = 0;
const R = () => `00000000-0000-4000-c000-${String(++seq).padStart(12, '0')}`;

export const IDS = { ryan: U(1), david: U(2), adam: U(3), support: U(9) };

const ck = (...labels) => labels.map((label, i) => ({ key: `c${i + 1}`, label }));

export const CATEGORIES = [
  { id: 'electronics', name: 'Electronics', icon: 'monitor', deposit_threshold: 200, sort: 1,
    checklist_template: ['Body and casing, no cracks or scratches', 'Screen or lens clean', 'Powers on and works', 'Battery and charger included', 'Cables and accessories'] },
  { id: 'tools', name: 'Tools', icon: 'tool', deposit_threshold: 150, sort: 2,
    checklist_template: ['Overall condition', 'Moving parts work', 'Battery or power cord', 'Bits, blades or accessories', 'Safety parts in place'] },
  { id: 'student', name: 'Student', icon: 'book', deposit_threshold: 100, sort: 3,
    checklist_template: ['Overall condition', 'All parts included', 'Clean', 'No marks, stains or tears'] },
];

export function buildSeed() {
  seq = 0;
  const users = [
    { id: IDS.ryan, username: 'ryan', password: '123', display_name: 'Ryan Patel', role: 'user', bio: 'Engineering student at Concordia. Moved to Montreal this fall.', area: 'H3G, Downtown', lat: 45.4972, lng: -73.5788, id_status: 'verified', id_verified_at: { t: -24 * 60 }, created_at: { t: -24 * 62 }, deleted: false },
    { id: IDS.david, username: 'david', password: '123', display_name: 'David Chen', role: 'user', bio: 'Photographer and weekend DIY person. Happy to share my gear with careful neighbours.', area: 'H2T, Plateau', lat: 45.5216, lng: -73.5862, id_status: 'verified', id_verified_at: { t: -24 * 200 }, created_at: { t: -24 * 210 }, deleted: false },
    { id: IDS.adam, username: 'adam', password: '123', display_name: 'Adam Roy', role: 'user', bio: 'McGill grad student. I lend things for free because sharing beats buying.', area: 'H3A, Milton Park', lat: 45.5065, lng: -73.5762, id_status: 'verified', id_verified_at: { t: -24 * 120 }, created_at: { t: -24 * 125 }, deleted: false },
    { id: IDS.support, username: 'support', password: '123', display_name: 'BorrowIt Support', role: 'support', bio: 'Trust and safety team.', area: 'Montreal', lat: 45.5017, lng: -73.5673, id_status: 'verified', id_verified_at: { t: -24 * 300 }, created_at: { t: -24 * 300 }, deleted: false },
  ];

  const identity_checks = [IDS.ryan, IDS.david, IDS.adam].map((uid, i) => ({
    id: R(), user_id: uid, provider: 'BorrowIt demo check', document_type: ['Driver\'s licence', 'Passport', 'Provincial ID card'][i], status: 'verified', created_at: { t: -24 * (60 + i * 70) },
  }));

  const payment_accounts = [
    { id: R(), user_id: IDS.ryan, kind: 'card', brand: 'Visa', last4: '4242', holder: 'Ryan Patel', created_at: { t: -24 * 59 } },
    { id: R(), user_id: IDS.ryan, kind: 'bank', brand: 'Desjardins', last4: '271', holder: 'Ryan Patel', created_at: { t: -24 * 59 } },
    { id: R(), user_id: IDS.david, kind: 'card', brand: 'Mastercard', last4: '4444', holder: 'David Chen', created_at: { t: -24 * 199 } },
    { id: R(), user_id: IDS.david, kind: 'bank', brand: 'RBC Royal Bank', last4: '908', holder: 'David Chen', created_at: { t: -24 * 199 } },
    { id: R(), user_id: IDS.adam, kind: 'card', brand: 'Visa', last4: '1881', holder: 'Adam Roy', created_at: { t: -24 * 119 } },
    { id: R(), user_id: IDS.adam, kind: 'bank', brand: 'TD Canada Trust', last4: '554', holder: 'Adam Roy', created_at: { t: -24 * 119 } },
  ];

  const base = { min_days: 1, max_days: 7, available_from: { d: -60 }, available_to: { d: 120 }, radius_km: 10, status: 'active', free_days_max: 0, late_fee: 0, deposit_required: false, deposit: 0, rules: '' };
  const item = (n, o) => ({ ...base, id: I(n), created_at: { t: -24 * (40 - n * 2) }, updated_at: { t: -24 * (40 - n * 2) }, ...o });
  const D = { owner_id: IDS.david, pickup_area: 'Plateau, near Mont-Royal metro', lat: 45.5223, lng: -73.5851 };
  const A = { owner_id: IDS.adam, pickup_area: 'Milton Park, near McGill', lat: 45.5071, lng: -73.5770 };
  const Y = { owner_id: IDS.ryan, pickup_area: 'Downtown, near Guy-Concordia metro', lat: 45.4960, lng: -73.5795 };

  const items = [
    item(1, { ...D, category_id: 'electronics', title: 'Canon EOS DSLR kit', icon: 'camera', declared_value: 1200, mode: 'rent', daily_price: 15, deposit_required: true, deposit: 300, late_fee: 20, max_days: 5,
      description: 'Canon EOS 80D with 18-135 mm lens, two batteries, charger, 64 GB card and a padded bag. Great for portfolio shoots, events and film projects.',
      rules: 'Keep it dry and use the bag when moving. No beach or snow shoots. Please return the batteries charged.',
      checklist: ck('Body, no scratches', 'Lens clean, caps on', 'Battery charge', 'Memory card included', 'Charger and strap') }),
    item(2, { ...D, category_id: 'electronics', title: 'Epson HD projector', icon: 'projector', declared_value: 600, mode: 'rent', daily_price: 8, deposit_required: true, deposit: 200, late_fee: 10,
      description: 'Epson Home Cinema 1080p projector with HDMI cable and remote. Perfect for movie nights, presentations or a game night with friends.',
      rules: 'Indoor use only. Let it cool down before packing.',
      checklist: ck('Lens clean, no scratches', 'Powers on, bright image', 'Remote with batteries', 'HDMI and power cables', 'Carry case') }),
    item(3, { ...D, category_id: 'tools', title: 'Cordless drill', icon: 'drill', declared_value: 180, mode: 'both', daily_price: 6, free_days_max: 1, deposit_required: true, deposit: 100, late_fee: 5,
      description: 'DeWalt 20V cordless drill with two batteries and a 30-piece bit set. Free for a quick one-day job, or rent it for longer projects.',
      rules: 'Use the right bit for concrete. Return the bits in the case.',
      checklist: ck('Drill body and chuck', 'Both batteries charge', 'Bit set complete', 'Charger') }),
    item(4, { ...D, category_id: 'tools', title: 'Ladder, 6 ft', icon: 'ladder', declared_value: 120, mode: 'borrow', daily_price: 0, max_days: 3,
      description: 'Sturdy aluminium step ladder, 6 feet. Good for painting, changing light bulbs or hanging curtains.',
      rules: 'You pick it up and drop it off. It fits in most cars with the seats down.',
      checklist: ck('Legs straight, no bends', 'Locking braces work', 'Rubber feet in place') }),
    item(5, { ...D, category_id: 'tools', title: '4-person camping tent', icon: 'tent', declared_value: 250, mode: 'rent', daily_price: 10, deposit_required: true, deposit: 100, late_fee: 10,
      description: 'Coleman 4-person dome tent with rain fly, poles, stakes and footprint. Sets up in about 10 minutes.',
      rules: 'Please dry it before packing if it rained.',
      checklist: ck('Tent body, no tears', 'Rain fly', 'All poles and stakes', 'Footprint and bag') }),
    item(6, { ...D, category_id: 'electronics', title: 'JBL Bluetooth speaker', icon: 'speaker', declared_value: 150, mode: 'rent', daily_price: 5, late_fee: 5,
      description: 'JBL Charge 5, loud and waterproof, with a USB-C cable. About 15 hours of battery.',
      checklist: ck('Body and grille', 'Charges and pairs', 'USB-C cable') }),

    item(7, { ...A, category_id: 'student', title: 'TI-84 Plus graphing calculator', icon: 'calculator', declared_value: 90, mode: 'borrow', daily_price: 0, max_days: 5,
      description: 'TI-84 Plus CE, allowed in most math and engineering exams. Comes with charging cable.',
      rules: 'Please reset it to default before returning.',
      checklist: ck('Screen, no cracks', 'All keys work', 'Charges', 'Cable and cover') }),
    item(8, { ...A, category_id: 'student', title: 'Navy suit, size 40R', icon: 'shirt', declared_value: 350, mode: 'rent', daily_price: 12, deposit_required: true, deposit: 100, late_fee: 15, max_days: 3,
      description: 'Navy two-piece suit, size 40R jacket, 34 waist pants. Dry cleaned. Ideal for interviews, career fairs and presentations.',
      rules: 'No smoking while wearing. Dry cleaning not needed for one use.',
      checklist: ck('Jacket, no stains', 'Pants, no stains', 'Buttons all there', 'Garment bag and hanger') }),
    item(9, { ...A, category_id: 'student', title: 'Moving dolly', icon: 'dolly', declared_value: 80, mode: 'borrow', daily_price: 0, max_days: 2,
      description: 'Folding hand truck, holds up to 150 kg. Made my last move up three floors so much easier.',
      checklist: ck('Wheels roll freely', 'Frame not bent', 'Straps included') }),
    item(10, { ...A, category_id: 'student', title: 'Organic chemistry textbook', icon: 'book', declared_value: 60, mode: 'borrow', daily_price: 0, max_days: 14,
      description: 'Klein, Organic Chemistry, 4th edition, with solutions manual. Some highlighting in early chapters.',
      checklist: ck('Cover and spine', 'No new writing or highlights', 'Solutions manual') }),
    item(11, { ...A, category_id: 'student', title: 'Lab coat and safety goggles', icon: 'flask', declared_value: 40, mode: 'borrow', daily_price: 0, max_days: 14,
      description: 'Medium white lab coat and anti-fog goggles. Washed and ready for your first chem lab.',
      checklist: ck('Coat clean, no stains', 'Goggles, no scratches') }),
    item(12, { ...A, category_id: 'tools', title: 'Snow shovel', icon: 'shovel', declared_value: 35, mode: 'borrow', daily_price: 0, max_days: 3,
      description: 'Ergonomic snow shovel with a metal edge. You will need one after the first big storm.',
      checklist: ck('Blade not cracked', 'Handle solid') }),
    item(13, { ...A, category_id: 'electronics', title: 'Universal power adapter', icon: 'plug', declared_value: 30, mode: 'borrow', daily_price: 0, max_days: 14,
      description: 'Travel adapter with USB-C and USB-A ports. Works with plugs from Europe, the UK, India and Asia.',
      checklist: ck('Body, no damage', 'All plug heads', 'USB ports work') }),

    item(14, { ...Y, category_id: 'electronics', title: 'Sony noise-cancelling headphones', icon: 'headphones', declared_value: 350, mode: 'rent', daily_price: 4, deposit_required: true, deposit: 100, late_fee: 5,
      description: 'Sony WH-1000XM4 with case and cable. Perfect for long study sessions in noisy libraries.',
      checklist: ck('Headband and ear pads', 'Noise cancelling works', 'Case and cable') }),
    item(15, { ...Y, category_id: 'student', title: 'Engineering drawing kit', icon: 'ruler', declared_value: 45, mode: 'borrow', daily_price: 0, max_days: 10,
      description: 'Compass set, T-square, triangles and scale ruler for first-year drafting courses.',
      checklist: ck('All pieces in the case', 'Compass tips intact') }),
  ];

  // ---- Bookings: history (settled with reviews), one active, one pending request.
  const bk = (n, o) => ({ id: B(n), ext_days: 0, ext_status: null, note: '', cancelled_by: null, late_fee: 0,
    handover_owner_code: null, handover_borrower_code: null, return_owner_code: null, return_borrower_code: null, ...o });
  const bookings = [
    bk(1, { item_id: I(12), owner_id: IDS.adam, borrower_id: IDS.ryan, mode: 'borrow', start_date: { d: -30 }, end_date: { d: -29 }, days: 2, daily_price: 0, rent_total: 0, deposit_amt: 0,
      status: 'settled', created_at: { t: -24 * 32 }, approved_at: { t: -24 * 31 }, active_at: { t: -24 * 30 }, due_at: { due: -29 }, returned_at: { t: -24 * 29 }, settled_at: { t: -24 * 29 + 1 } }),
    bk(2, { item_id: I(6), owner_id: IDS.david, borrower_id: IDS.adam, mode: 'rent', start_date: { d: -21 }, end_date: { d: -20 }, days: 2, daily_price: 5, rent_total: 10, deposit_amt: 0, late_fee: 5,
      status: 'settled', created_at: { t: -24 * 23 }, approved_at: { t: -24 * 22 }, active_at: { t: -24 * 21 }, due_at: { due: -20 }, returned_at: { t: -24 * 20 }, settled_at: { t: -24 * 20 + 1 } }),
    bk(3, { item_id: I(5), owner_id: IDS.david, borrower_id: IDS.ryan, mode: 'rent', start_date: { d: -14 }, end_date: { d: -12 }, days: 3, daily_price: 10, rent_total: 30, deposit_amt: 100, late_fee: 10,
      status: 'settled', created_at: { t: -24 * 16 }, approved_at: { t: -24 * 15 }, active_at: { t: -24 * 14 }, due_at: { due: -12 }, returned_at: { t: -24 * 12 }, settled_at: { t: -24 * 12 + 1 } }),
    bk(4, { item_id: I(14), owner_id: IDS.ryan, borrower_id: IDS.adam, mode: 'rent', start_date: { d: -1 }, end_date: { d: 2 }, days: 4, daily_price: 4, rent_total: 16, deposit_amt: 100, late_fee: 5,
      status: 'active', created_at: { t: -24 * 3 }, approved_at: { t: -24 * 2 }, active_at: { t: -24 }, due_at: { due: 2 },
      handover_owner_code: '418306', handover_borrower_code: '927154', return_owner_code: '305728', return_borrower_code: '681493' }),
    bk(5, { item_id: I(2), owner_id: IDS.david, borrower_id: IDS.adam, mode: 'rent', start_date: { d: 5 }, end_date: { d: 6 }, days: 2, daily_price: 8, rent_total: 16, deposit_amt: 200, late_fee: 10,
      status: 'requested', created_at: { t: -3 }, note: 'Hi David, I would like it for a movie night with my lab group on Saturday. I can pick it up Friday evening.' }),
  ];

  const checklists = [];
  const checklist_entries = [];
  const mkChecklists = (b, phases) => {
    const it = items.find((x) => x.id === b.item_id);
    phases.forEach((phase, pi) => {
      const cid = phase === 'handover' ? C(Number(b.id.slice(-2)) * 2) : C(Number(b.id.slice(-2)) * 2 + 1);
      const done = phase === 'handover' ? !!b.active_at : !!b.returned_at;
      checklists.push({ id: cid, booking_id: b.id, phase, owner_matched: done, borrower_matched: done, owner_ok: done, borrower_ok: done,
        owner_ok_at: done ? (phase === 'handover' ? b.active_at : b.returned_at) : null, borrower_ok_at: done ? (phase === 'handover' ? b.active_at : b.returned_at) : null, created_at: b.approved_at });
      if (done) {
        it.checklist.forEach((c) => checklist_entries.push({ id: R(), checklist_id: cid, booking_id: b.id, phase, item_key: c.key, label: c.label, condition: 'good', note: '', photo_path: null, author_id: b.owner_id,
          created_at: phase === 'handover' ? b.active_at : b.returned_at }));
      }
      void pi;
    });
  };
  bookings.forEach((b) => { if (b.status !== 'requested') mkChecklists(b, ['handover', 'return']); });

  const payments = [
    { id: R(), booking_id: B(2), user_id: IDS.adam, kind: 'rent', amount: 10, status: 'paid', label: 'Rent, 2 days', created_at: { t: -24 * 21 } },
    { id: R(), booking_id: B(2), user_id: IDS.david, kind: 'payout', amount: 9, status: 'paid', label: 'Payout after 10% commission', created_at: { t: -24 * 20 + 1 } },
    { id: R(), booking_id: B(3), user_id: IDS.ryan, kind: 'rent', amount: 30, status: 'paid', label: 'Rent, 3 days', created_at: { t: -24 * 14 } },
    { id: R(), booking_id: B(3), user_id: IDS.ryan, kind: 'deposit_hold', amount: 100, status: 'released', label: 'Deposit hold', created_at: { t: -24 * 14 } },
    { id: R(), booking_id: B(3), user_id: IDS.ryan, kind: 'deposit_release', amount: 100, status: 'paid', label: 'Deposit released', created_at: { t: -24 * 12 + 1 } },
    { id: R(), booking_id: B(3), user_id: IDS.david, kind: 'payout', amount: 27, status: 'paid', label: 'Payout after 10% commission', created_at: { t: -24 * 12 + 1 } },
    { id: R(), booking_id: B(4), user_id: IDS.adam, kind: 'rent', amount: 16, status: 'paid', label: 'Rent, 4 days', created_at: { t: -24 } },
    { id: R(), booking_id: B(4), user_id: IDS.adam, kind: 'deposit_hold', amount: 100, status: 'held', label: 'Deposit hold', created_at: { t: -24 } },
  ];

  const reviews = [
    { id: R(), booking_id: B(1), author_id: IDS.ryan, target_id: IDS.adam, stars: 5, body: 'Adam was super friendly and the shovel saved me after the first storm. Thanks!', reported: false, created_at: { t: -24 * 28 } },
    { id: R(), booking_id: B(1), author_id: IDS.adam, target_id: IDS.ryan, stars: 5, body: 'Returned on time and clean. Great borrower.', reported: false, created_at: { t: -24 * 28 } },
    { id: R(), booking_id: B(2), author_id: IDS.adam, target_id: IDS.david, stars: 5, body: 'Speaker was in perfect condition and David was flexible with pickup time.', reported: false, created_at: { t: -24 * 19 } },
    { id: R(), booking_id: B(2), author_id: IDS.david, target_id: IDS.adam, stars: 5, body: 'Smooth handover, would lend again.', reported: false, created_at: { t: -24 * 19 } },
    { id: R(), booking_id: B(3), author_id: IDS.ryan, target_id: IDS.david, stars: 4, body: 'Tent was great for our Mont-Tremblant trip. Pickup took a bit of coordination.', reported: false, created_at: { t: -24 * 11 } },
    { id: R(), booking_id: B(3), author_id: IDS.david, target_id: IDS.ryan, stars: 5, body: 'Tent came back dry and packed properly. Thank you Ryan.', reported: false, created_at: { t: -24 * 11 } },
  ];

  const messages = [
    { id: R(), item_id: I(2), owner_id: IDS.david, other_id: IDS.adam, from_id: IDS.adam, body: 'Hi David, is the projector bright enough for a living room with some light?', created_at: { t: -5 }, read_at: { t: -4 } },
    { id: R(), item_id: I(2), owner_id: IDS.david, other_id: IDS.adam, from_id: IDS.david, body: 'Yes, it is 3000 lumens. Close the blinds and it looks great.', created_at: { t: -4 }, read_at: { t: -3.5 } },
    { id: R(), item_id: I(2), owner_id: IDS.david, other_id: IDS.adam, from_id: IDS.adam, body: 'Perfect, sending a request now.', created_at: { t: -3.1 }, read_at: null },
  ];

  const notifications = [
    { id: R(), user_id: IDS.david, kind: 'request', text: 'Adam Roy requested your Epson HD projector', link: `#/booking/${B(5)}`, key: `req-${B(5)}`, read: false, created_at: { t: -3 } },
    { id: R(), user_id: IDS.ryan, kind: 'welcome', text: 'Welcome to BorrowIt. Your identity is verified.', link: '#/profile', key: `welcome-${IDS.ryan}`, read: true, created_at: { t: -24 * 60 } },
  ];

  return {
    users, identity_checks, payment_accounts, categories: CATEGORIES.map((c) => ({ ...c })), items, item_photos: [], bookings,
    checklists, checklist_entries, payments, messages, reviews, disputes: [], notifications, reports: [], blocks: [],
  };
}

// Order matters for foreign keys when inserting.
export const TABLES = ['users', 'identity_checks', 'payment_accounts', 'categories', 'items', 'item_photos', 'bookings', 'checklists',
  'checklist_entries', 'payments', 'messages', 'reviews', 'disputes', 'notifications', 'reports', 'blocks'];

void X;
