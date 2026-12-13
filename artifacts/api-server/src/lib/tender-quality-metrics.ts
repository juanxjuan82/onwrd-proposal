export interface TenderQualityMetricItem {
  recommendation?: string | null;
  status: string;
  rawData?: unknown;
}

export function calculateTenderQualityMetrics(
  items: TenderQualityMetricItem[],
  windowDays = 28,
) {
  const actionable = items.filter((item) =>
    item.recommendation === "PURSUE" || item.recommendation === "CONSIDER",
  );
  const accepted = actionable.filter((item) => item.status === "saved").length;
  const dismissed = items.filter((item) => item.status === "dismissed");
  const dismissalReasons: Record<string, number> = {};

  for (const item of dismissed) {
    const raw = item.rawData as { feedback?: { reason?: string } } | null;
    const reason = raw?.feedback?.reason ?? "unclassified";
    dismissalReasons[reason] = (dismissalReasons[reason] ?? 0) + 1;
  }

  const weeks = Math.max(windowDays / 7, 1);
  return {
    windowDays,
    discovered: items.length,
    actionable: actionable.length,
    accepted,
    dismissed: dismissed.length,
    acceptanceRate: actionable.length ? Number((accepted / actionable.length).toFixed(3)) : 0,
    acceptedPerWeek: Number((accepted / weeks).toFixed(2)),
    dismissalReasons,
  };
}
