"use client";

import { useActionState } from "react";
import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { moderateFeedback } from "./actions";

export function FeedbackReviewForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(moderateFeedback, {});
  return <Form action={action} className="mt-4 space-y-3">
    <input name="ratingId" type="hidden" value={id} />
    <fieldset disabled={pending} className="space-y-3">
      <p className="text-xs text-muted-foreground">Approve to share the original feedback only with its assigned rider. Any 1–5-star rating may be approved. If the comment contains sensitive details, keep it admin-only. Ratings and original comments are never edited by this review.</p>
      <div className="flex flex-wrap gap-2">
        <Button name="decision" value="approved" type="submit">Approve for rider</Button>
        <Button name="decision" value="private" type="submit" variant="outline">Keep admin-only / revoke access</Button>
        <Button name="decision" value="pending" type="submit" variant="ghost">Mark pending</Button>
      </div>
    </fieldset>
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    {state.saved && <p role="status" className="text-sm text-green-700 dark:text-green-400">Review saved.</p>}
    {pending && <p role="status" className="text-sm text-muted-foreground">Saving review…</p>}
  </Form>;
}
