# Rider rating totals and refresh

Staff/Admin Delivery and Rider Deliveries now use the **same existing**
`get_rider_rating_summaries` RPC on mount, every 15 seconds while visible, when
returning to the tab/window, and via **Refresh ratings**. The RPC's account/role
guards and `count(*)`/average computation are unchanged. No new SQL is required
for this refresh/display change. This does not replace any separate moderation
migration required by the earlier panel revision.

Staff/Admin shows one overall total card per rider. Delivery rows label their
repeated aggregate **Overall**; it is never summed once per order row. Rider
Deliveries labels the number **submitted ratings**, distinct from Delivered count.
The assignment dropdown uses the refreshed summary too. Internal summaries still
include valid pending/private/negative feedback regardless of public moderation.

If a refresh fails, retain the last successful aggregate and show an error instead
of replacing it with a fabricated zero. Auth changes clear cached data and discard
in-flight results belonging to the previous session. The poller pauses in hidden
tabs, coalesces concurrent requests, and cleans up on unmount.

## Verify after web deployment

1. Note one rider's baseline submitted-rating count, **N**, in Staff and Rider.
2. On a customer's own delivered order assigned to that rider, select stars,
   press Submit rating and verify the successful confirmation.
3. Leave the Staff and Rider views visible. Within 15 seconds (or via Refresh
   ratings), both must show **N+1**, with the same average. A second successful
   submission on a different eligible order must yield **N+2**.
4. Additional deliveries without feedback must not increment the rating count.
   Multiple staff delivery rows for that rider must not multiply it either.
5. If a fresh RPC still returns 1, check successful saved submissions before
   modifying data. This change does **not** insert missing ratings, force a count
   of 2, edit transactions, or bypass one-rating-per-delivery eligibility.

`npm run test:rider-ratings` exercises hook lifecycle, 1→2 updates, error handling,
session isolation and Staff/Rider rendering with mocked RPCs. It does not prove
the number of records currently saved in production. Hosted cross-device testing
with intended test orders is still required.
