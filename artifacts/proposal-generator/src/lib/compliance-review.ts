export type ComplianceReviewResult = "submission-type-updated" | "blocked" | "started";

export async function runComplianceReviewAction(input: {
  persistedSubmissionType: string;
  selectedSubmissionType: string;
  hasMandatoryGaps: boolean;
  generateWithPlaceholders: boolean;
  saveSubmissionType: (submissionType: string) => Promise<void>;
  refreshCompliancePlan: () => Promise<void>;
  startGeneration: (generateWithPlaceholders: boolean) => Promise<void>;
}): Promise<ComplianceReviewResult> {
  if (input.persistedSubmissionType !== input.selectedSubmissionType) {
    await input.saveSubmissionType(input.selectedSubmissionType);
    await input.refreshCompliancePlan();
    return "submission-type-updated";
  }

  if (input.hasMandatoryGaps && !input.generateWithPlaceholders) {
    return "blocked";
  }

  await input.startGeneration(input.generateWithPlaceholders);
  return "started";
}
