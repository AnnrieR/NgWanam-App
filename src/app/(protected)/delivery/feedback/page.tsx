import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FeedbackRefreshButton } from "./refresh-button";

export const dynamic = "force-dynamic";
type ApprovedFeedback = { id: string; rating: number; comment: string | null; customer_initials: string; created_at: string };

export default async function RiderFeedbackPage() {
  await requireRole(["delivery"]);
  const supabase = await createClient();
  // No caller-supplied rider ID: the RPC enforces auth.uid(), active rider role,
  // and admin approval. Never fall back to reading the raw ratings table.
  const { data, error } = await supabase.rpc("get_my_approved_rider_feedback");
  const feedback = (data ?? []) as ApprovedFeedback[];
  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Customer Feedback</h1><p className="mt-2 text-sm text-muted-foreground">Admin-approved feedback about your own deliveries. Feedback is private, not posted on the public website.</p></div>
      <FeedbackRefreshButton />
    </header>
    <p className="text-sm text-muted-foreground">Your overall rating includes all valid submissions, even comments still awaiting review. This list includes approved comments only. Refresh to check for new approvals or revoked access.</p>
    {error ? <p role="alert" className="rounded-xl border p-4">Approved feedback could not be loaded. Please refresh or ask admin to check the feedback setup.</p>
      : !feedback.length ? <p role="status" className="rounded-xl border p-5 text-muted-foreground">No admin-approved feedback for your deliveries yet.</p>
        : feedback.map(row => <article key={row.id} className="rounded-xl border bg-background p-5">
          <h2 className="text-lg font-bold">{Number(row.rating).toFixed(1)} / 5 · {row.customer_initials}</h2>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{row.comment || "No written comment."}</p>
          <p className="mt-3 text-xs text-muted-foreground">{new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(new Date(row.created_at))} · Approved by admin</p>
        </article>)}
  </div>;
}
