import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const code = ts.transpileModule(fs.readFileSync("src/app/(protected)/orders/[orderId]/rating-actions.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const id = "10000000-0000-0000-0000-000000000001";
const missing = { code: "PGRST202", message: "Could not find the function public.submit_delivery_rating_with_consent in the schema cache" };
function setup(responses = [null], denied = false) {
  const calls = [], refreshed = [], loaded = { exports: {} };
  const mocks = {
    "@/lib/auth": { requireRole: async roles => { assert.deepEqual(roles, ["customer"]); if (denied) throw Error("denied"); } },
    "@/lib/supabase/server": { createClient: async () => ({ rpc: async (name, payload) => { calls.push({ name, payload }); assert(responses.length, "Unexpected extra RPC/retry"); return { error: responses.shift() }; } }) },
    "@/lib/revalidate-order-views": { revalidateOrderViews: orderId => refreshed.push(orderId) },
    "next/cache": { revalidatePath: path => refreshed.push(path) },
  };
  new Function("exports", "require", "console", code)(loaded.exports, name => { assert(Object.hasOwn(mocks, name)); return mocks[name]; }, { warn: () => {} });
  return { submit: loaded.exports.submitDeliveryRating, calls, refreshed };
}
function form(values = {}) { const data = new FormData(); for (const [key, value] of Object.entries({ orderId: id, rating: "5", comment: "Good delivery", ...values })) data.set(key, value); return data; }
for (const allowPublic of ["", "on"]) {
  const test = setup(); assert((await test.submit({}, form({ allowPublic }))).saved);
  assert.equal(test.calls.length, 1); assert.equal(test.calls[0].name, "submit_delivery_rating_with_consent");
  assert.equal(test.calls[0].payload.p_allow_public, allowPublic === "on");
  assert(test.refreshed.includes(id) && test.refreshed.includes("/admin/feedback"));
}
for (const error of [missing, { code: "42883", message: "function public.submit_delivery_rating_with_consent(uuid,integer,text,boolean) does not exist" }]) {
  const test = setup([error, null]); const result = await test.submit({}, form());
  assert(result.saved && result.notice.includes("not been published"));
  assert.equal(test.calls[1].name, "submit_delivery_rating");
  assert.deepEqual(test.calls[1].payload, { p_order_id: id, p_rating: 5, p_comment: "Good delivery" });
  assert.equal(test.calls.length, 2);
}
{
  const test = setup([missing]); const result = await test.submit({}, form({ allowPublic: "on" }));
  assert(!result.saved && result.error.includes("Uncheck the optional"));
  assert.equal(test.calls.length, 1, "Never silently discard public consent or publish on the old schema");
  assert.equal(test.refreshed.length, 0);
}
for (const error of [
  { code: "42501", message: "permission denied" }, { code: "23505", message: "duplicate key" },
  { code: "P0001", message: "This delivery has already been rated." },
  { code: "P0001", message: "Only your own successfully delivered order can be rated." },
  { code: "PGRST202", message: "Some unrelated function is unavailable" },
  { code: "42883", message: "function public.submit_delivery_rating does not exist" },
  { code: "NETWORK", message: "Timeout" },
]) {
  const test = setup([error]); const result = await test.submit({}, form());
  assert(result.error && !result.saved); assert.equal(test.calls.length, 1, "Do not retry another RPC for eligibility/duplicates/ambiguous failures");
  assert.equal(test.refreshed.length, 0);
}
{
  const test = setup([missing, { code: "P0001", message: "Only your own successfully delivered order can be rated." }]);
  const result = await test.submit({}, form()); assert(result.error.includes("Only your own delivered")); assert(!result.saved);
}
for (const patch of [{ orderId: "-".repeat(36) }, { rating: "0" }, { rating: "6" }, { rating: "4.5" }, { comment: "x".repeat(501) }]) {
  const test = setup([]); assert((await test.submit({}, form(patch))).error); assert.equal(test.calls.length, 0);
}
await assert.rejects(setup([], true).submit({}, form()), /denied/);
console.log("PASS rating compatibility: current consent RPC; private-only legacy fallback solely for a missing consent function; explicit opt-in never silently dropped; no retries on duplicate/ownership/permission/network failures; existing RPC guards remain in control. Mocked RPC only; no real feedback/order writes.");
