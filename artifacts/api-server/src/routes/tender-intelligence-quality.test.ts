import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("./tender-intelligence.ts", import.meta.url), "utf8");

describe("tender intelligence human feedback and scorecard", () => {
  it("requires and stores a structured reason when a discovery is dismissed", () => {
    const updateRoute = route.slice(
      route.indexOf('router.patch("/discovered-tenders/:id"'),
      route.indexOf("// ── Promote discovered tender"),
    );
    assert.match(updateRoute, /allowedDismissalReasons/);
    assert.match(updateRoute, /status === "dismissed".*dismissalReason/);
    assert.match(updateRoute, /feedback: \{ \.\.\.previousFeedback, reason: dismissalReason/);
  });

  it("marks a successful manual promotion as human-saved", () => {
    const promoteRoute = route.slice(
      route.indexOf('router.post("/discovered-tenders/:id/promote"'),
      route.indexOf("// ── Search Profiles"),
    );
    assert.match(promoteRoute, /promoteDiscoveredTender\(id, "new", \{ humanAccepted: true \}\)/);
  });

  it("exposes a 28-day metrics window", () => {
    assert.match(route, /router\.get\("\/tender-intelligence\/quality-metrics"/);
    assert.match(route, /Date\.now\(\) - 28 \* 24 \* 60 \* 60 \* 1000/);
    assert.match(route, /res\.json\(calculateTenderQualityMetrics\(items\)\)/);
  });
});
