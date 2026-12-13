import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { selectWeeklyShortlist } from "./weekly-shortlist.js";

describe("selectWeeklyShortlist", () => {
  it("excludes scored notices that fail live crawler eligibility", () => {
    const result = selectWeeklyShortlist([
      {
        recommendation: "PURSUE",
        title: "Gender policy consultancy",
        description: "Review an institutional gender policy and prepare policy recommendations.",
      },
      {
        recommendation: "CONSIDER",
        title: "Supply of IT equipment",
        description: "Supply and delivery of computers and networking hardware.",
      },
    ]);
    assert.deepEqual(result, { pursue: [], consider: [] });
  });

  it("includes an exact service-title match for human review only", () => {
    const candidate = {
      recommendation: "CONSIDER",
      title: "Procurement of Communication Services for the PEU",
      description: "Procurement of Communication Services for the PEU",
      deadline: new Date(Date.now() + 21 * 86_400_000),
    };
    assert.deepEqual(selectWeeklyShortlist([candidate]), {
      pursue: [],
      consider: [candidate],
    });
  });

  it("caps the combined shortlist at three, prioritizing pursue leads", () => {
    const fullScope = (title: string, recommendation: string) => ({
      title,
      recommendation,
      description:
        "The firm will develop a communications strategy, create public information materials, " +
        "conduct stakeholder interviews, manage a regional awareness campaign, and deliver final reports.",
      deadline: new Date(Date.now() + 30 * 86_400_000),
    });
    const result = selectWeeklyShortlist([
      fullScope("Pursue A", "PURSUE"),
      fullScope("Pursue B", "PURSUE"),
      fullScope("Consider A", "CONSIDER"),
      fullScope("Consider B", "CONSIDER"),
    ]);
    assert.deepEqual(
      [...result.pursue, ...result.consider].map((item) => item.title),
      ["Pursue A", "Pursue B", "Consider A"],
    );
  });
});
