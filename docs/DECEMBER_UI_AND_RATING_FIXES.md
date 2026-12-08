# Landing, checkout selection and rating submission corrections

- Hero location moved below **The Original and Best Pancit in Town**:
  **Lumang Palengke, Batangas City**, followed by the existing database street address.
  No database address or branch data is rewritten.
- Order Online uses a two-column grid with a width-bounded, centered illustration.
  Browser, phone and logo remain inside the illustration's layout box; negative
  left offsets and fixed desktop illustration widths have been removed.
- PWD and Senior Citizen cards use the same selected border/background treatment
  as Payment Method. Selecting both highlights both; deselecting restores neutral
  styling. Notes, eligibility acknowledgment and all computations remain unchanged.

## Rating error and schema compatibility

The screenshot's old generic error did not distinguish a missing consent RPC from
an ineligible/duplicate order. An unapplied feedback moderation migration can make
the new consent-aware submission RPC unavailable even when the original private
rating function and rating form still work.

Submission now tries the consent-aware RPC normally. **Only** if PostgreSQL or
PostgREST explicitly reports that exact function missing (`42883` / `PGRST202`)
and public consent is **unchecked**, it uses the existing 3-argument rating RPC.
That function retains the same ownership, delivered-order and one-rating-per-delivery
guards. No alternate save is attempted for duplicate/permission/eligibility/network
errors or ambiguous failures. No data is inserted with privileged/service-role access.

If consent is checked on the older schema, show actionable guidance rather than
silently dropping the customer's choice. A successful older-schema save is explicitly
not published as a public testimonial. This compatibility fix does **not** install
moderation fields/RLS or enable public approval; those still require the separately
prepared `20261124010000_moderate_rider_feedback.sql` migration, tested first.

Duplicate and delivered-order eligibility errors have specific messages. Unknown
failures retain the form selection and log only a sanitized error code (no customer
details, order ID, comment, key or raw provider/database message).

No real hosted rating save or production schema was inspected by these tests.
The local Docker daemon is unavailable, so real PostgreSQL migration verification
remains pending. Do not assume the screenshot proves missing SQL rather than another
failure; check the actual error code/schema if a live save still fails after deploy.

## Checks

- `node scripts/test-rating-compatibility.mjs`: mocked RPC success/fallback/consent,
  no unsafe retries, duplicate/eligibility errors, role/input validation.
- `npm run test:discount-request`: selection highlights and unchanged totals/payloads.
- Build then `node scripts/test-landing-alignment.mjs`: hero text order, headless
  browser geometry with built CSS/mocked data. Reports effective viewport widths;
  actual phones and hosted confirmation still require manual checks.
