import assert from "node:assert/strict";
import { test } from "node:test";
import { confirmAcknowledgement } from "../src/middleware/premium.js";

const PENDING = "ACKNOWLEDGEMENT_STATE_PENDING";
const ACKNOWLEDGED = "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED";

test("already acknowledged purchase is not acknowledged again", async () => {
  await confirmAcknowledgement(
    ACKNOWLEDGED,
    async () => assert.fail("Unexpected acknowledgement"),
    async () => assert.fail("Unexpected recheck"),
  );
});

test("pending acknowledgement is confirmed exactly once", async () => {
  let calls = 0;
  await confirmAcknowledgement(
    PENDING,
    async () => { calls++; },
    async () => assert.fail("Unexpected recheck"),
  );
  assert.equal(calls, 1);
});

test("network error recovers when Google confirms acknowledgement", async () => {
  await confirmAcknowledgement(
    PENDING,
    async () => { throw new Error("Network error"); },
    async () => ACKNOWLEDGED,
  );
});

test("unconfirmed acknowledgement rejects access", async () => {
  await assert.rejects(confirmAcknowledgement(
    PENDING,
    async () => { throw new Error("Network error"); },
    async () => PENDING,
  ));
});

test("unknown acknowledgement state is rejected", async () => {
  await assert.rejects(confirmAcknowledgement(
    "UNKNOWN",
    async () => assert.fail("Unexpected acknowledgement"),
    async () => assert.fail("Unexpected recheck"),
  ), /Unknown Google Play/);
});

test("missing acknowledgement state is rejected", async () => {
  await assert.rejects(confirmAcknowledgement(
    undefined,
    async () => assert.fail("Unexpected acknowledgement"),
    async () => assert.fail("Unexpected recheck"),
  ), /Unknown Google Play/);
});

test("failed acknowledgement and failed recheck reject access", async () => {
  await assert.rejects(confirmAcknowledgement(
    PENDING,
    async () => { throw new Error("Network error"); },
    async () => { throw new Error("Recheck failed"); },
  ));
});