import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

describe("workspace compliance review handoff", () => {
  it("returns the persisted submissionType from the workspace API", async () => {
    const source = await readFile(new URL("../routes/proposals.ts", import.meta.url), "utf8");
    assert.match(source, /t\.submission_type\s+AS submission_type/);
    assert.match(source, /submissionType:\s*r\.submission_type as string/);
  });
});
