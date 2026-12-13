import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateTenderQualityMetrics } from "./tender-quality-metrics.js";

describe("calculateTenderQualityMetrics", () => {
  it("counts human-saved actionable leads and dismissal reasons over 28 days", () => {
    const result = calculateTenderQualityMetrics([
      { status: "saved", recommendation: "PURSUE" },
      { status: "new", recommendation: "CONSIDER" },
      { status: "dismissed", recommendation: "SKIP", rawData: { feedback: { reason: "not_relevant" } } },
      { status: "dismissed", recommendation: "PURSUE", rawData: { feedback: { reason: "not_relevant" } } },
    ]);
    assert.equal(result.windowDays, 28);
    assert.equal(result.discovered, 4);
    assert.equal(result.actionable, 3);
    assert.equal(result.accepted, 1);
    assert.equal(result.acceptedPerWeek, 0.25);
    assert.deepEqual(result.dismissalReasons, { not_relevant: 2 });
  });

  it("does not count automatically linked opportunities as human accepted", () => {
    const result = calculateTenderQualityMetrics([
      { status: "new", recommendation: "PURSUE", rawData: { opportunityId: 1 } },
    ]);
    assert.equal(result.accepted, 0);
  });
});
