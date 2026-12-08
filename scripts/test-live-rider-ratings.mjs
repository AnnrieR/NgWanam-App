import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import * as icons from "lucide-react";

function load(file, mocks, hooks = React, globals = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const loaded = { exports: {} };
  new Function("exports", "require", ...Object.keys(globals), code)(loaded.exports, name => {
    if (name === "react") return hooks;
    if (name === "react/jsx-runtime") return jsx;
    assert(Object.hasOwn(mocks, name), `Unexpected import ${name}`); return mocks[name];
  }, ...Object.values(globals));
  return loaded.exports;
}
const slots = []; let cursor = 0, mount, cleanup, authCallback, unsubscribed = false;
const pending = [], events = new Map(), docEvents = new Map();
let interval, cleared = false, reads = 0;
const document = { hidden: false, addEventListener: (name, fn) => docEvents.set(name, fn), removeEventListener: name => docEvents.delete(name) };
const window = { setInterval: (fn, ms) => { assert.equal(ms, 15000); interval = fn; return 1; }, clearInterval: () => { cleared = true; }, addEventListener: (name, fn) => events.set(name, fn), removeEventListener: name => events.delete(name) };
const hooks = {
  useState: initial => { const index = cursor++; if (!(index in slots)) slots[index] = initial; return [slots[index], value => { slots[index] = value; }]; },
  useRef: initial => { const index = cursor++; if (!(index in slots)) slots[index] = { current: initial }; return slots[index]; },
  useCallback: fn => fn, useEffect: fn => { mount ??= fn; },
};
const { useLiveRiderRatings: runRatingHook } = load("src/hooks/use-live-rider-ratings.ts", {
  "@/lib/supabase/client": { createClient: () => ({
    rpc: name => { assert.equal(name, "get_rider_rating_summaries"); reads++; return new Promise((resolve, reject) => pending.push({ resolve, reject })); },
    auth: { onAuthStateChange: fn => { authCallback = fn; return { data: { subscription: { unsubscribe: () => { unsubscribed = true; } } } }; } },
  }) },
}, hooks, { window, document });
const initial = [{ rider_id: "rider-1", average_rating: 5, rating_count: 1 }];
const renderHook = () => { cursor = 0; return runRatingHook(initial); };
const flush = () => new Promise(resolve => setImmediate(resolve));
renderHook(); cleanup = mount();
pending.shift().resolve({ data: initial, error: null }); await flush();
assert.equal(renderHook().summaries[0].rating_count, 1);
interval();
pending.shift().resolve({ data: [{ rider_id: "rider-1", average_rating: "4.5", rating_count: "2" }], error: null }); await flush();
assert.equal(renderHook().summaries[0].rating_count, 2);
assert.equal(renderHook().summaries[0].average_rating, 4.5);
events.get("focus")(); pending.shift().resolve({ data: null, error: { message: "offline" } }); await flush();
assert(renderHook().error); assert.equal(renderHook().summaries[0].rating_count, 2, "A failed refresh must never invent/reset a count");
document.hidden = true; const beforeHidden = reads; interval(); renderHook().refresh(); assert.equal(reads, beforeHidden);
document.hidden = false; docEvents.get("visibilitychange")();
pending.shift().resolve({ data: initial, error: null }); await flush(); assert(!renderHook().error);
renderHook().refresh(); renderHook().refresh(); assert.equal(pending.length, 1, "Concurrent refreshes must be coalesced");
pending.shift().resolve({ data: initial, error: null }); await flush(); assert.equal(pending.length, 1, "One follow-up serves queued refreshes");
pending.shift().resolve({ data: initial, error: null }); await flush();
renderHook().refresh(); const stale = pending.shift();
authCallback("SIGNED_OUT", null);
stale.resolve({ data: initial, error: null }); await flush();
assert.equal(renderHook().summaries.length, 0, "An old session response must never restore another account's data");
assert(renderHook().error);
cleanup(); assert(cleared && unsubscribed && !events.size && !docEvents.size);
const afterCleanup = reads; renderHook().refresh(); assert.equal(reads, afterCleanup);

const noop = () => null;
const live = [{ rider_id: "rider-1", average_rating: 4.5, rating_count: 2 }];
const ratingMock = { useLiveRiderRatings: () => ({ summaries: live, error: false, loading: false, refresh: noop }) };
function nodes(tree) { return Array.isArray(tree) ? tree.flatMap(nodes) : tree && typeof tree === "object" ? [tree, ...nodes(tree.props?.children)] : []; }
const summary = load("src/components/rider-rating-summary.tsx", {
  "lucide-react": icons, "@/components/ui/button": { Button: noop }, "@/hooks/use-live-rider-ratings": ratingMock,
});
assert(JSON.stringify(summary.RiderRatingSummaryCard({ riderId: "rider-1", initial, failed: false })).includes("4.5 / 5 · 2 submitted ratings"));
let seeds;
const monitoring = load("src/components/delivery-monitoring.tsx", {
  "next/link": { default: noop }, "next/navigation": { useRouter: () => ({ refresh: noop }) }, "lucide-react": icons,
  "@/components/ui/form": { Form: noop }, "@/components/ui/form-select": { FormSelect: noop, SelectOption: noop },
  "@/components/ui/form-input": { Input: noop }, "@/components/ui/label": { Label: noop }, "@/components/ui/button": { Button: noop },
  "@/components/ui/table": Object.fromEntries(["Table", "TableHeader", "TableRow", "TableHead", "TableBody", "TableCell"].map(name => [name, noop])),
  "@/app/(protected)/staff/actions": { assignDelivery: noop }, "@/app/(protected)/staff/delivery/assign-button": { AssignButton: noop },
  "@/hooks/use-live-rider-ratings": { useLiveRiderRatings: initial => { seeds = initial; return ratingMock.useLiveRiderRatings(); } },
}, { ...React, useState: initial => [initial, noop], useTransition: () => [false, fn => fn()] });
const rows = [1, 2].map(number => ({ id: `delivery-${number}`, orderId: `order-${number}`, number, customer: "Customer", phone: "", address: "", orderStatus: "completed", status: "delivered", riderId: "rider-1", rider: "Rider", average: 5, ratingCount: 1 }));
const tree = monitoring.DeliveryMonitoring({ rows, riders: [{ id: "rider-1", name: "Rider", average: 5, count: 1 }], failed: false, ratingsFailed: false, admin: false, initialQuery: "", initialStatus: "", noticeError: false });
assert.equal(seeds.length, 1, "Two order rows for one rider must not duplicate the initial aggregate");
assert.equal(nodes(tree).filter(node => node.type === "h3").length, 1, "Show one overall total card per rider");
const markup = JSON.stringify(tree);
assert(markup.includes("4.5 / 5 · 2 submitted ratings") && markup.includes("Overall: 4.5 / 5 · 2 submitted ratings"));
assert(!markup.includes("5.0 / 5 · 1"), "Do not display stale per-row counts after the live summary refresh");
console.log("PASS live rider ratings: saved RPC count 1→2 on polling/focus/manual refresh; numeric normalization; hidden-page pause; error preserves last count; coalesced requests; auth/unmount cleanup; Staff and Rider use same count; repeated delivery rows do not inflate totals. Mocked RPC/React only; no real rating writes.");
