"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function FeedbackRefreshButton() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <Button type="button" variant="outline" disabled={pending} onClick={() => startTransition(() => router.refresh())}>{pending ? "Refreshing…" : "Refresh feedback"}</Button>;
}
