"use server";

import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { revalidateOrderViews } from "@/lib/revalidate-order-views";
import { revalidatePath } from "next/cache";

export type RatingState = { error?: string; saved?: boolean; notice?: string };

export async function submitDeliveryRating(_previous: RatingState, formData: FormData): Promise<RatingState> {
  await requireRole(["customer"]);
  const orderId = String(formData.get("orderId") ?? "");
  const rating = Number(formData.get("rating"));
  const comment = String(formData.get("comment") ?? "").trim();
  const allowPublic = formData.get("allowPublic") === "on";
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(orderId) || !Number.isInteger(rating) || rating<1 || rating>5 || comment.length>500) return { error: "Choose 1–5 stars and keep your comment within 500 characters." };
  const supabase = await createClient();
  let { error } = await supabase.rpc("submit_delivery_rating_with_consent", { p_order_id: orderId, p_rating: rating, p_comment: comment || null, p_allow_public: allowPublic });
  let legacySave = false;
  const missingConsentFunction = error && ["PGRST202", "42883"].includes(error.code) && error.message.includes("submit_delivery_rating_with_consent");
  if (missingConsentFunction) {
    // Support older deployed schemas only for a non-public submission. Both RPCs
    // enforce own delivered-order eligibility and one rating per delivery.
    // Never silently drop an explicit request to grant public-use consent.
    if (allowPublic) return { error: "Public testimonial permission is not available yet. Uncheck the optional public-testimonial box to submit your rating without publication, or ask the administrator to finish the feedback update." };
    ({ error } = await supabase.rpc("submit_delivery_rating", { p_order_id: orderId, p_rating: rating, p_comment: comment || null }));
    legacySave = !error;
  }
  if (error) {
    console.warn("Delivery rating save unavailable:", error.code ?? "unknown");
    if (error.code === "23505" || error.message.includes("already been rated")) return { error: "You have already rated this delivery. Refresh to see your saved rating." };
    if (error.message.includes("Only your own successfully delivered order")) return { error: "Only your own delivered order can be rated. Refresh the order and check its delivery status." };
    return { error: "Rating could not be saved right now. Your selection has been kept. Please retry or contact restaurant support." };
  }
  revalidateOrderViews(orderId);
  revalidatePath("/admin/feedback");
  return { saved: true, ...(legacySave ? { notice: "Rating saved. It has not been published as a public testimonial." } : {}) };
}
