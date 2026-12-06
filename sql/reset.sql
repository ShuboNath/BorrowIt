-- BorrowIt: reset the demo data
-- Puts every user, item, booking, message and notification back to the starting sample data.
-- How to use: Supabase dashboard > SQL Editor > New query > paste this file > Run.
-- Uploaded photo files stay in the storage bucket, but nothing points to them anymore.
-- Afterwards, reload the app on every device (pull to refresh, or close and reopen it).

truncate table public.users, public.identity_checks, public.payment_accounts, public.categories, public.items, public.item_photos, public.bookings, public.checklists, public.checklist_entries, public.payments, public.messages, public.reviews, public.disputes, public.notifications, public.reports, public.blocks cascade;
select public.borrowit_seed();
