import {
  matchRequirementsToKnowledge,
  type RequirementForKnowledgeMatch,
  type RequirementKnowledgeMatch,
  type MatchedKnowledgeSource,
} from "./deterministic-knowledge-matching.js";
import type { ApprovedKnowledgeDoc } from "./approved-knowledge.js";

export interface OrganizationProfileInput {
  legalName?: string | null;
  authorizedRepresentative?: string | null;
  businessAddress?: string | null;
  telephone?: string | null;
  contactEmail?: string | null;
  incorporationCountry?: string | null;
  idbMemberCountry?: string | null;
}

export interface EoiRequirementInput extends RequirementForKnowledgeMatch {
  isMandatory: boolean | null;
}

export interface CorporateDocumentInput {
  id: number;
  title: string;
  corporateDocumentKind?: string | null;
  isApproved: boolean;
  sourceUrl?: string | null;
}

export interface EoiRequirementPlanItem {
  requirementId: number;
  requirementText: string;
  isMandatory: boolean;
  status: "evidence_available" | "missing_evidence" | "address_in_draft";
  evidenceKnowledgeIds: number[];
  note: string;
}

export interface EoiPreflight {
  submissionType: "eoi";
  pagePlan: {
    maximumPages: number | null;
    experienceBudgetPercent: 65;
    instruction: string;
  };
  requirementPlan: EoiRequirementPlanItem[];
  missingFirmFacts: string[];
  missingExperienceFields: Array<{
    knowledgeDocumentId: number;
    title: string;
    fields: string[];
  }>;
  missingCorporateDocuments: string[];
  selectedExperienceIds: number[];
  hasMandatoryGaps: boolean;
}

const FIRM_FIELDS: Array<{ key: keyof OrganizationProfileInput; label: string }> = [
  { key: "legalName", label: "Legal name of consulting firm" },
  { key: "authorizedRepresentative", label: "Authorized legal representative" },
  { key: "businessAddress", label: "Firm address" },
  { key: "telephone", label: "Firm telephone number" },
  { key: "contactEmail", label: "Contact person's email address" },
];

const EXPERIENCE_FIELDS: Array<{
  key: keyof MatchedKnowledgeSource["experience"];
  label: string;
}> = [
  { key: "activityDescription", label: "Activity description" },
  { key: "services", label: "Services / capability areas" },
  { key: "startDate", label: "Start date" },
  { key: "endDate", label: "End date" },
  { key: "participationPercentage", label: "ONWRD participation percentage" },
  { key: "deliveryRole", label: "Prime, subconsultant, or JV role" },
  { key: "responsibilityLevel", label: "Technical, supervisory, or administrative responsibility" },
  { key: "country", label: "Country" },
  { key: "region", label: "Region" },
  { key: "caribbeanRelevance", label: "Caribbean relevance" },
  { key: "publicCitationPermission", label: "Public-citation permission" },
];

const REQUIRED_CORPORATE_DOCUMENTS = [
  { kind: "articles_of_incorporation", label: "Articles of Incorporation" },
  { kind: "certificate_of_incorporation", label: "Certificate of Incorporation or an accepted equivalent" },
];

function hasValue(value: unknown): boolean {
  return value !== null && value !== undefined &&
    (typeof value !== "string" || value.trim().length > 0) &&
    (!Array.isArray(value) || value.length > 0);
}

function relevantExperience(matches: RequirementKnowledgeMatch[]): MatchedKnowledgeSource[] {
  const records = new Map<number, MatchedKnowledgeSource>();
  for (const match of matches) {
    for (const source of match.sources) {
      if (source.docType === "case_study") records.set(source.knowledgeDocumentId, source);
    }
  }
  return [...records.values()].sort(
    (a, b) => b.score - a.score || a.knowledgeDocumentId - b.knowledgeDocumentId,
  );
}

function requirementIsEvidenceHeavy(text: string): boolean {
  return /\b(experience|expertise|activities|capabilit|resources|qualifications|participation|responsibilit|project|communication)\b/i.test(text);
}

export function buildEoiPreflight(input: {
  requirements: EoiRequirementInput[];
  approvedDocuments: ApprovedKnowledgeDoc[];
  corporateDocuments: CorporateDocumentInput[];
  profile: OrganizationProfileInput | null;
  fullSourceText: string;
  pageLimit: number | null;
}): EoiPreflight {
  const matches = matchRequirementsToKnowledge(input.requirements, input.approvedDocuments);
  const matchesByRequirement = new Map(matches.map((match) => [match.requirementId, match]));
  const experiences = relevantExperience(matches);
  const experienceById = new Map(experiences.map((source) => [source.knowledgeDocumentId, source]));
  const missingFirmFacts = FIRM_FIELDS
    .filter(({ key }) => !hasValue(input.profile?.[key]))
    .map(({ label }) => label);

  const missingExperienceFields = experiences
    .map((source) => ({
      knowledgeDocumentId: source.knowledgeDocumentId,
      title: source.title,
      fields: EXPERIENCE_FIELDS
        .filter(({ key }) => !hasValue(source.experience[key]))
        .map(({ label }) => label),
    }))
    .filter((record) => record.fields.length > 0);
  if (experiences.length === 0) {
    missingExperienceFields.push({
      knowledgeDocumentId: 0,
      title: "Relevant approved experience",
      fields: ["Add and approve at least one relevant case study or experience record."],
    });
  }

  const source = input.fullSourceText.toLowerCase();
  const needsArticles = /articles? of (?:incorporation|association)/i.test(source);
  const needsCertificate = /certificate of (?:incorporation|amalgamation|amendment|continuance)/i.test(source);
  const requiredCorporateDocs = REQUIRED_CORPORATE_DOCUMENTS.filter((document) =>
    document.kind === "articles_of_incorporation" ? needsArticles : needsCertificate,
  );
  const approvedKinds = new Set(
    input.corporateDocuments
      .filter((document) => document.isApproved)
      .map((document) => document.corporateDocumentKind),
  );
  const hasCertificateEquivalent = [
    "certificate_of_incorporation",
    "certificate_of_amalgamation",
    "certificate_of_amendment",
    "certificate_of_continuance",
  ].some((kind) => approvedKinds.has(kind));
  const missingCorporateDocuments = requiredCorporateDocs
    .filter((document) =>
      document.kind === "certificate_of_incorporation"
        ? !hasCertificateEquivalent
        : !approvedKinds.has(document.kind),
    )
    .map((document) => document.label);

  const requirementPlan = input.requirements.map((requirement) => {
    const match = matchesByRequirement.get(requirement.id);
    const evidenceKnowledgeIds = match?.sources.map((source) => source.knowledgeDocumentId) ?? [];
    const mustHaveFirmData =
      /\b(legal name|representative|authorized|authorised|address|telephone|phone|contact person|e-mail|email)\b/i.test(requirement.requirementText);
    const mustHaveCorporateDoc =
      /\b(articles|certificate of incorporation|incorporation document)\b/i.test(requirement.requirementText);
    const mustHaveExperience =
      requirementIsEvidenceHeavy(requirement.requirementText) ||
      /\bparticipation|execution period|responsibility level|country and region\b/i.test(requirement.requirementText);
    const hasMissingRelevantEvidence =
      (mustHaveFirmData && missingFirmFacts.length > 0) ||
      (mustHaveCorporateDoc && missingCorporateDocuments.length > 0) ||
      (mustHaveExperience && (
        experiences.length === 0 ||
        missingExperienceFields.some((record) => record.fields.length > 0)
      ));
    const status: EoiRequirementPlanItem["status"] = hasMissingRelevantEvidence
      ? "missing_evidence"
      : requirementIsEvidenceHeavy(requirement.requirementText) && evidenceKnowledgeIds.length > 0
        ? "evidence_available"
        : "address_in_draft";
    return {
      requirementId: requirement.id,
      requirementText: requirement.requirementText,
      isMandatory: requirement.isMandatory ?? true,
      status,
      evidenceKnowledgeIds,
      note: status === "missing_evidence"
        ? "Add the missing firm or experience evidence, or explicitly choose to generate with placeholders."
        : status === "evidence_available"
          ? "Approved source material is available; the draft must cite it and preserve attribution."
          : "The draft can address this item from the source instructions.",
    };
  });

  const hasMandatoryGaps =
    missingFirmFacts.length > 0 ||
    missingExperienceFields.some((record) => record.fields.length > 0) ||
    missingCorporateDocuments.length > 0 ||
    requirementPlan.some((item) => item.isMandatory && item.status === "missing_evidence");

  return {
    submissionType: "eoi",
    pagePlan: {
      maximumPages: input.pageLimit,
      experienceBudgetPercent: 65,
      instruction: input.pageLimit
        ? `Do not exceed ${input.pageLimit} pages. This is a ceiling, not a target; do not pad. Reserve most space for evaluated qualifications and relevant experience.`
        : "Use only the space needed; reserve most space for evaluated qualifications and relevant experience. Do not pad.",
    },
    requirementPlan,
    missingFirmFacts,
    missingExperienceFields,
    missingCorporateDocuments,
    selectedExperienceIds: experiences.map((source) => source.knowledgeDocumentId),
    hasMandatoryGaps,
  };
}

function matrixValue(value: unknown, label: string): string {
  if (Array.isArray(value)) value = value.join(", ");
  const normalized = String(value ?? "").trim();
  return normalized.replaceAll("|", "\\|").replaceAll("\n", "<br/>") ||
    `[NEEDS ONWRD INPUT: ${label}]`;
}

export function buildEoiExperienceMatrix(
  sources: MatchedKnowledgeSource[],
): string {
  if (sources.length === 0) {
    return "No approved, relevant experience records are available.\n\n[NEEDS ONWRD INPUT: Add and approve relevant experience records.]";
  }
  const header = [
    "| Client / assignment | Activities | Services | Participation | Period | ONWRD role and responsibility | Country / region | Caribbean relevance | Citation permission | Source |",
    "|---|---|---|---:|---|---|---|---|---|---|",
  ];
  const rows = sources.map((source) => {
    const e = source.experience;
    return `| ${matrixValue(e.clientProjectName ?? source.title, "client/project name")} | ` +
      `${matrixValue(e.activityDescription, "activity description")} | ` +
      `${matrixValue(e.services, "services/capability areas")} | ` +
      `${matrixValue(e.participationPercentage === null ? null : `${e.participationPercentage}%`, "participation percentage")} | ` +
      `${matrixValue(e.startDate || e.endDate ? `${e.startDate ?? "[start date needed]"} – ${e.endDate ?? "[end date needed]"}` : null, "execution dates")} | ` +
      `${matrixValue([e.deliveryRole, e.responsibilityLevel].filter(Boolean).join(" / ") || null, "role and responsibility level")} | ` +
      `${matrixValue([e.country, e.region].filter(Boolean).join(" / ") || null, "country and region")} | ` +
      `${matrixValue(e.caribbeanRelevance === null ? null : e.caribbeanRelevance ? (e.caribbeanRelevanceDetail || "Yes") : "No", "Caribbean relevance")} | ` +
      `${matrixValue(e.publicCitationPermission === null ? null : e.publicCitationPermission ? "Approved" : "Not approved", "public-citation permission")} | ` +
      `${matrixValue(source.sourceUrl, "source link")} |`;
  });
  return [...header, ...rows].join("\n");
}

export function buildEoiDetailedExperienceRecords(
  sources: MatchedKnowledgeSource[],
): string {
  if (sources.length === 0) return buildEoiExperienceMatrix(sources);
  return sources.map((source) => [
    `### ${source.experience.clientProjectName || source.title}`,
    `**Activities:** ${matrixValue(source.experience.activityDescription, "activity description")}`,
    `**Services:** ${matrixValue(source.experience.services, "services/capability areas")}`,
    `**Execution dates:** ${matrixValue(source.experience.startDate || source.experience.endDate ? `${source.experience.startDate ?? "[start date needed]"} – ${source.experience.endDate ?? "[end date needed]"}` : null, "execution dates")}`,
    `**Participation:** ${matrixValue(source.experience.participationPercentage === null ? null : `${source.experience.participationPercentage}%`, "participation percentage")}`,
    `**Role:** ${matrixValue(source.experience.deliveryRole, "prime/subconsultant/JV role")}`,
    `**Responsibility level:** ${matrixValue(source.experience.responsibilityLevel, "technical/supervisory/administrative level")}`,
    `**Country/region:** ${matrixValue([source.experience.country, source.experience.region].filter(Boolean).join(" / ") || null, "country and region")}`,
    `**Caribbean relevance:** ${matrixValue(source.experience.caribbeanRelevance === null ? null : source.experience.caribbeanRelevance ? (source.experience.caribbeanRelevanceDetail || "Yes") : "No", "Caribbean relevance")}`,
    `**Contract value:** ${source.experience.contractValue ?? "[Not provided]"}`,
    `**Reference/contact:** ${source.experience.referenceContact ?? "[Not provided]"}`,
    `**Public-citation permission:** ${matrixValue(source.experience.publicCitationPermission === null ? null : source.experience.publicCitationPermission ? "Approved" : "Not approved", "public-citation permission")}`,
    `**Source:** ${source.sourceUrl ?? "[source link not recorded]"}`,
    `**Approved source narrative:**\n${source.excerpt}`,
  ].join("\n")).join("\n\n");
}
