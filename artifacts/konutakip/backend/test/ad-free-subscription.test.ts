import assert from "node:assert/strict";
import { test } from "node:test";
import { getAdFreeSubscription } from "../src/middleware/premium.js";

const now = Date.parse("2026-11-27T12:00:00Z");
const expiryTime = "2026-12-27T12:00:00Z";
const line = {
  productId: "konutakip_premium_reklam",
  expiryTime,
  offerDetails: { basePlanId: "reklamsiz-aylik" },
  autoRenewingPlan: { autoRenewEnabled: true },
};

test("monthly ad-free access accepts active, grace and unexpired canceled subscriptions", () => {
  for (const state of ["ACTIVE", "IN_GRACE_PERIOD", "CANCELED"]) {
    const result = getAdFreeSubscription({
      subscriptionState: `SUBSCRIPTION_STATE_${state}`,
      startTime: "2026-11-26T12:00:00Z",
      lineItems: [{ ...line, autoRenewingPlan: { autoRenewEnabled: state !== "CANCELED" } }],
    }, now);
    assert.deepEqual(result, { kind: "subscription", expiresAt: "2026-12-27T12:00:00.000Z", state, startedAt: "2026-11-26T12:00:00Z", autoRenewing: state !== "CANCELED" });
  }
});

test("pending, hold, paused, expired and unknown states grant no access", () => {
  for (const state of ["PENDING", "ON_HOLD", "PAUSED", "EXPIRED", "PENDING_PURCHASE_CANCELED", "OTHER"]) {
    assert.equal(getAdFreeSubscription({ subscriptionState: `SUBSCRIPTION_STATE_${state}`, lineItems: [line] }, now), null);
  }
});

test("incorrect product, base plan, renewal type and date cannot grant access", () => {
  for (const invalid of [
    { ...line, productId: "konutakip_premium_aylik" },
    { ...line, offerDetails: { basePlanId: "annual" } },
    { ...line, autoRenewingPlan: undefined },
    { ...line, expiryTime: "2026-11-27T12:00:00Z" },
    { ...line, expiryTime: "invalid" },
  ]) {
    assert.equal(getAdFreeSubscription({ subscriptionState: "SUBSCRIPTION_STATE_ACTIVE", lineItems: [invalid] }, now), null);
  }
});

test("renewal selects the latest matching plan and ignores unrelated line items", () => {
  const result = getAdFreeSubscription({
    subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    lineItems: [
      line,
      { ...line, expiryTime: "2027-01-27T12:00:00Z" },
      { ...line, expiryTime: "2027-02-27T12:00:00Z", offerDetails: { basePlanId: "other-plan" } },
    ],
  }, now);
  assert.equal(result?.expiresAt, "2027-01-27T12:00:00.000Z");
});
