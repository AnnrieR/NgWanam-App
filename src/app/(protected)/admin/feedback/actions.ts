"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type FeedbackState = { error?: string; saved?: boolean };

export async function moderateFeedback(_previous: FeedbackState, form: FormData): Promise<FeedbackState> {
  await requireRole(["admin"]);
  const id = String(form.get("ratingId") ?? "");
  const decision = String(form.get("decision") ?? "");
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) || !["approved", "private", "pending"].includes(decision)) return { error: "Choose a valid feedback record and review decision." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_rider_feedback", { p_rating_id: id, p_decision: decision });
  if (error) return { error: "Review could not be saved. Check that the private rider-feedback migration is installed, refresh and try again." };
  revalidatePath("/admin/feedback");
  revalidatePath("/delivery/feedback");
  revalidatePath("/");
  return { saved: true };
}
