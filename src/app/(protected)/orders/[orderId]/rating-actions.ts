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
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(orderId) || !Number.isInteger(rating) || rating<1 || rating>5 || comment.length>500) return { error: "Choose 1–5 stars and keep your comment within 500 characters." };
  const supabase = await createClient();
  // Original RPC supports both baseline and moderated schemas and retains all
  // own-delivered-order / once-only guards. No public-consent workflow remains.
  const { error } = await supabase.rpc("submit_delivery_rating", { p_order_id: orderId, p_rating: rating, p_comment: comment || null });
  if (error) {
    console.warn("Delivery rating save unavailable:", error.code ?? "unknown");
    if (error.code === "23505" || error.message.includes("already been rated")) return { error: "You have already rated this delivery. Refresh to see your saved rating." };
    if (error.message.includes("Only your own successfully delivered order")) return { error: "Only your own delivered order can be rated. Refresh the order and check its delivery status." };
    return { error: "Rating could not be saved right now. Your selection has been kept. Please retry or contact restaurant support." };
  }
  revalidateOrderViews(orderId);
  revalidatePath("/admin/feedback");
  return { saved: true, notice: "Rating saved. Your comment goes to admin for review; only admin-approved feedback is shared with your rider. Nothing is posted on the public website." };
}
