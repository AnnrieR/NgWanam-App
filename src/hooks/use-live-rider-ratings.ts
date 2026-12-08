"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type RiderRatingSummary = { rider_id: string; average_rating: number; rating_count: number };

/** Same ownership/role-checked RPC for Staff, Admin and Rider. No raw feedback reads. */
export function useLiveRiderRatings(initial: RiderRatingSummary[], initiallyFailed = false) {
  const [summaries, setSummaries] = useState(initial);
  const [error, setError] = useState(initiallyFailed);
  const [loading, setLoading] = useState(false);
  const refreshRef = useRef<() => void>(() => {});
  const refresh = useCallback(() => refreshRef.current(), []);

  useEffect(() => {
    const client = createClient();
    let disposed = false, fetching = false, queued = false, generation = 0;
    let owner: string | null | undefined;
    async function fetchSummaries() {
      if (disposed || document.hidden) return;
      if (fetching) { queued = true; return; }
      fetching = true;
      const requestGeneration = generation;
      setLoading(true);
      try {
        const { data, error: readError } = await client.rpc("get_rider_rating_summaries");
        if (disposed || requestGeneration !== generation) return;
        if (readError || !Array.isArray(data)) { setError(true); return; }
        setSummaries(data.map(row => ({ rider_id: row.rider_id, average_rating: Number(row.average_rating), rating_count: Number(row.rating_count) })));
        setError(false);
      } catch {
        if (!disposed && requestGeneration === generation) setError(true);
      } finally {
        fetching = false;
        if (!disposed) {
          setLoading(false);
          if (queued) { queued = false; void fetchSummaries(); }
        }
      }
    }
    refreshRef.current = () => { void fetchSummaries(); };
    const onVisible = () => { void fetchSummaries(); };
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      const nextOwner = session?.user.id ?? null;
      if (owner !== undefined && owner === nextOwner) return;
      owner = nextOwner;
      generation += 1;
      setSummaries([]);
      setError(!nextOwner);
      // Do not await another Supabase request inside the auth callback.
      if (nextOwner) queueMicrotask(() => { if (!disposed) void fetchSummaries(); });
    });
    const timer = window.setInterval(onVisible, 15000);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    void fetchSummaries();
    return () => {
      disposed = true;
      refreshRef.current = () => {};
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      subscription.unsubscribe();
    };
  }, []);

  return { summaries, error, loading, refresh };
}
