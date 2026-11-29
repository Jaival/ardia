import assert from "node:assert/strict";
import test from "node:test";
import { applyUpstreamServices, LITE_BUG_FORM_URL, LITE_PRODUCT_NAME, liteBugFormPage } from "../upstreamServices.win.ts";
import { bugFormPage, BUG_FORM_URL } from "../../reportProblem.ts";
import { reportedOffSite, usesUpstreamServices } from "../../../../browser/src/platform/upstreamServices.ts";
import { post } from "../../../../browser/src/state/telemetry/transport.ts";
import { questionsFor } from "../../../../browser/src/state/onboarding/onboarding.ts";

test("the Lite bug form is upstream's form, query and all, on the fork's repository", () => {
  const upstream = bugFormPage("what happened", "1.0.0", "Windows");
  const lite = liteBugFormPage("what happened", "1.0.0", "Windows");
  assert.ok(upstream.url.startsWith(`${BUG_FORM_URL}?`));
  assert.equal(lite.url, LITE_BUG_FORM_URL + upstream.url.slice(BUG_FORM_URL.length));
  assert.equal(lite.trimmed, upstream.trimmed);
});

test("a Windows build turns upstream's services off: no telemetry post, no crash-report question, reports go off site", async () => {
  globalThis.document ??= { title: "" };
  assert.equal(usesUpstreamServices(), true);
  assert.ok(questionsFor("searchPrivacy").some((q) => q.id === "crash"));
  applyUpstreamServices();
  assert.equal(usesUpstreamServices(), false);
  assert.equal(document.title, LITE_PRODUCT_NAME);
  assert.ok(!questionsFor("searchPrivacy").some((q) => q.id === "crash"));
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => assert.fail("telemetry never reaches the network");
  try {
    assert.equal(await post("events", "{}", 1), 200);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(reportedOffSite(null, "menu"), true);
});
