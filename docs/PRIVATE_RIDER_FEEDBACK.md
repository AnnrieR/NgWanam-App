# Private rider feedback — current flow

This replaces the public-testimonial flow in PANEL_REVISIONS.md and the rating
compatibility guidance in DECEMBER_UI_AND_RATING_FIXES.md.

Customer submits stars/comment → admin reviews → only the assigned rider can
read approved feedback at `/delivery/feedback`. Any 1–5-star submission may be
approved. Pending/admin-only comments are never returned to riders. Customer
initials are shown, not account/order/contact details. Admin should keep comments
containing sensitive details admin-only. Original comments are never edited.
All valid submissions still count toward internal averages, regardless of review.

No testimonials remain on the landing page; there is no public-consent checkbox.
The migration revokes anonymous/authenticated access to the old public testimonial
RPC if installed. Historical public-consent/review data is preserved but is not
reused as approval for sharing with a rider. All existing rider reviews start pending.

## Deployment

1. Test `npm run test:feedback:db` on an approved LOCAL PostgreSQL container via
   `FEEDBACK_TEST_DB_CONTAINER`. The scratch test covers both original schema
   and previously installed November moderation schema. Never point it at production.
2. After backup and SQL review, apply only
   `supabase/migrations/20261209010000_admin_approved_rider_feedback.sql`
   through the approved production SQL administrator. It is transactional and
   does not reset/reseed orders, accounts or inventory. Do NOT run the November
   public-testimonial migration as a prerequisite: this migration is standalone
   on the existing delivery-rating schema.
3. Deploy compatible web code. Before migration, new admin/rider feedback queries
   fail closed; ordinary customer submission still uses the original checked RPC.
4. Verify actual customer submission, pending invisibility, admin approval of a
   negative rating, visibility only to its rider, revocation + rider Refresh,
   unchanged internal counts/averages, and no public testimonials.

## Verification limits

Local Docker is unavailable during this change. Real SQL/RLS execution and hosted
verification remain pending; SQL source assertions are not PostgreSQL tests.
Mocked action/UI tests and lint/build results are reported separately.
An already open rider page may retain displayed feedback until refresh/navigation;
revocation stops subsequent RPC reads, not screenshots or data already seen.
