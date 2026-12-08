"use client";

import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLiveRiderRatings, type RiderRatingSummary } from "@/hooks/use-live-rider-ratings";

export function RiderRatingSummaryCard({ riderId, initial, failed }: { riderId: string; initial: RiderRatingSummary[]; failed: boolean }) {
  const { summaries, error, loading, refresh } = useLiveRiderRatings(initial, failed);
  const summary = summaries.find(row => row.rider_id === riderId);
  return <section aria-label="Your rider rating" className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border bg-background p-4">
    <Star aria-hidden="true" className="size-6 text-amber-500" />
    <div className="min-w-0 flex-1">
      <h2 className="text-sm font-semibold">Your overall rider rating</h2>
      <p aria-live="polite" className="mt-1 text-sm font-bold">{summary
        ? `${Number(summary.average_rating).toFixed(1)} / 5 · ${Number(summary.rating_count)} submitted ${Number(summary.rating_count) === 1 ? "rating" : "ratings"}`
        : error ? "Ratings temporarily unavailable." : "No submitted ratings yet."}</p>
      <p className="mt-1 text-xs text-muted-foreground">Total across all your rated deliveries, not the Delivered order count. Updates every 15 seconds while this page is visible.</p>
      {error && summary && <p role="status" className="mt-1 text-xs text-amber-700 dark:text-amber-400">Refresh failed. Showing the last loaded count.</p>}
    </div>
    <Button type="button" size="sm" variant="outline" onClick={refresh} disabled={loading}>{loading ? "Refreshing…" : "Refresh ratings"}</Button>
  </section>;
}
