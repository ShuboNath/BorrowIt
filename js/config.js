// BorrowIt configuration.
// The anon key is a public key by design. Never put the service_role key here.
export const CONFIG = {
  SUPABASE_URL: 'https://huihjsriknvvhrvysvcj.supabase.co',
  SUPABASE_ANON_KEY:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh1aWhqc3Jpa252dmhydnlzdmNqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1MTMzODUsImV4cCI6MjExMjA4OTM4NX0.xks6yepFrQq5BD95l-tMQ9V4ThA7rcR_7yY-zoBhWyM',
  SUPABASE_JS: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js',
  PHOTO_BUCKET: 'photos',
  COMMISSION_RATE: 0.10,          // platform commission taken from the owner's payout on paid rentals
  REVIEW_WINDOW_DAYS: 7,
  NON_RETURN_CLAIM_DAYS: 2,       // overdue days after which the owner can claim the deposit
  DUE_HOUR: 20,                   // items are due back at 8 PM on the end date
  CURRENCY: 'CAD',
};
