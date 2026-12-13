import { evaluateCrawlerEligibility } from "./crawler-eligibility.js";

type WeeklyShortlistCandidate = {
  title: string;
  description?: string | null;
  deadline?: Date | string | null;
  recommendation?: string | null;
};

/** Select up to three recent leads for human review without bypassing promotion gates. */
export function selectWeeklyShortlist<T extends WeeklyShortlistCandidate>(
  rankedTenders: T[],
): { pursue: T[]; consider: T[] } {
  const eligible = rankedTenders.filter((tender) => {
    const result = evaluateCrawlerEligibility({
      title: tender.title,
      description: tender.description ?? tender.title,
      deadline: tender.deadline,
      recommendation: tender.recommendation ?? "SKIP",
    });
    if (result.eligible) return true;

    // A strong title can be shown to a person when source access blocks scope extraction.
    // This only affects review email selection; it does not promote the discovery.
    return (
      tender.recommendation !== "SKIP" &&
      result.contentQuality === "title_only" &&
      result.positiveSignals.length > 0 &&
      result.negativeSignals.length === 0
    );
  });

  const pursue = eligible
    .filter((tender) => tender.recommendation === "PURSUE")
    .slice(0, 3);
  const consider = eligible
    .filter((tender) => tender.recommendation === "CONSIDER")
    .slice(0, Math.max(0, 3 - pursue.length));
  return { pursue, consider };
}
