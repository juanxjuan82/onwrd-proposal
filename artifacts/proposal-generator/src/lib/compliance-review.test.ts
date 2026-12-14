import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runComplianceReviewAction } from "./compliance-review.js";
import { googleDocFailureMessage } from "./google-doc-action.js";

describe("compliance review action", () => {
  it("starts full generation when selected and persisted types already match", async () => {
    const calls: string[] = [];
    const result = await runComplianceReviewAction({
      persistedSubmissionType: "eoi",
      selectedSubmissionType: "eoi",
      hasMandatoryGaps: false,
      generateWithPlaceholders: false,
      saveSubmissionType: async () => { calls.push("save"); },
      refreshCompliancePlan: async () => { calls.push("refresh"); },
      startGeneration: async () => { calls.push("run-full-generation"); },
    });
    assert.equal(result, "started");
    assert.deepEqual(calls, ["run-full-generation"]);
  });

  it("saves a changed type and refreshes once, then generates on the next action", async () => {
    const calls: string[] = [];
    const actions = {
      saveSubmissionType: async (type: string) => { calls.push(`save:${type}`); },
      refreshCompliancePlan: async () => { calls.push("refresh"); },
      startGeneration: async () => { calls.push("run-full-generation"); },
    };
    const first = await runComplianceReviewAction({
      persistedSubmissionType: "unknown",
      selectedSubmissionType: "eoi",
      hasMandatoryGaps: true,
      generateWithPlaceholders: true,
      ...actions,
    });
    assert.equal(first, "submission-type-updated");
    assert.deepEqual(calls, ["save:eoi", "refresh"]);

    const second = await runComplianceReviewAction({
      persistedSubmissionType: "eoi",
      selectedSubmissionType: "eoi",
      hasMandatoryGaps: true,
      generateWithPlaceholders: true,
      ...actions,
    });
    assert.equal(second, "started");
    assert.deepEqual(calls, ["save:eoi", "refresh", "run-full-generation"]);
  });

  it("blocks mandatory gaps without override and sends the explicit placeholder override", async () => {
    const calls: boolean[] = [];
    const options = {
      persistedSubmissionType: "eoi",
      selectedSubmissionType: "eoi",
      hasMandatoryGaps: true,
      saveSubmissionType: async () => {},
      refreshCompliancePlan: async () => {},
      startGeneration: async (withPlaceholders: boolean) => { calls.push(withPlaceholders); },
    };
    const blocked = await runComplianceReviewAction({ ...options, generateWithPlaceholders: false });
    assert.equal(blocked, "blocked");
    assert.deepEqual(calls, []);

    const overridden = await runComplianceReviewAction({ ...options, generateWithPlaceholders: true });
    assert.equal(overridden, "started");
    assert.deepEqual(calls, [true]);
  });

  it("keeps the dialog click wired and clearly labels the placeholder decision", async () => {
    const source = await readFile(new URL("../pages/proposals-workspace.tsx", import.meta.url), "utf8");
    assert.match(source, /runComplianceReviewAction\(/);
    assert.match(source, /onClick=\{\(event\) => \{[\s\S]*confirmGenerate\(/);
    assert.match(source, /Generate with placeholders/);
    assert.match(source, /Missing mandatory information[\s\S]*Generate with placeholders/);
  });

  it("directs disconnected and unconfigured Google Doc creation to Settings", () => {
    assert.match(googleDocFailureMessage(401), /Settings → Google Docs/);
    assert.match(googleDocFailureMessage(401), /Connect your account/);
    assert.match(googleDocFailureMessage(400), /destination folder/);
    assert.match(googleDocFailureMessage(400), /Settings → Google Docs/);
  });
});
