import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { classifySubmissionType, extractSubmissionPageLimit } from "./submission-type.js";
import { buildEoiPreflight, buildEoiExperienceMatrix } from "./eoi-preflight.js";
import {
  buildBriefText,
  buildDraftSystemPrompt,
  EOI_SECTION_DEFINITIONS,
  SECTION_DEFINITIONS,
} from "./proposal-draft-service.js";
import { matchRequirementsToKnowledge } from "./deterministic-knowledge-matching.js";

describe("EOI-aware proposal generation", () => {
  it("classifies EOI, RFP, RFQ, and unknown source documents", () => {
    assert.equal(classifySubmissionType("Expression of Interest for qualifications"), "eoi");
    assert.equal(classifySubmissionType("Request for Proposals: technical proposal"), "rfp");
    assert.equal(classifySubmissionType("Request for Quotation"), "rfq");
    assert.equal(classifySubmissionType("Invitation to participate"), "unknown");
    assert.equal(extractSubmissionPageLimit("The submission shall not exceed 15 pages"), 15);
  });

  it("passes bounded full source text to drafting and preserves the generic RFP schema", () => {
    const rawText = `BEGIN REQUIREMENTS ${"x ".repeat(7000)} END DOCUMENT ATTACHMENTS`;
    const brief = buildBriefText({
      title: "Test EOI",
      agency: "Agency",
      category: "General",
      description: "short summary only",
      rawText,
      submissionType: "eoi",
      submissionPageLimit: 15,
    }, []);
    assert.match(brief, /BEGIN REQUIREMENTS/);
    assert.match(brief, /END DOCUMENT ATTACHMENTS/);
    assert.match(buildDraftSystemPrompt("eoi"), /not a full RFP technical proposal/i);
    assert.match(buildDraftSystemPrompt("eoi"), /Do not add pricing, methodology, work plan/);
    assert.equal(EOI_SECTION_DEFINITIONS.length, 10);
    assert.ok(EOI_SECTION_DEFINITIONS.some((section) => section.key === "relevant_experience_matrix"));
    assert.ok(EOI_SECTION_DEFINITIONS.some((section) => section.key === "corporate_documents"));
    assert.ok(SECTION_DEFINITIONS.some((section) => section.key === "investment"));
  });

  it("requires an explicit placeholder decision when mandatory EOI evidence is incomplete", () => {
    const preflight = buildEoiPreflight({
      requirements: [{ id: 1, category: "general", requirementText: "Firm legal name, address and contact email", isMandatory: true }],
      approvedDocuments: [],
      corporateDocuments: [],
      profile: null,
      fullSourceText: "Articles of Incorporation and Certificate of Incorporation",
      pageLimit: 15,
    });
    assert.equal(preflight.hasMandatoryGaps, true);
    assert.deepEqual(preflight.missingCorporateDocuments, [
      "Articles of Incorporation",
      "Certificate of Incorporation or an accepted equivalent",
    ]);
    assert.ok(preflight.missingFirmFacts.length >= 4);
  });

  it("renders every requested matrix field and visible placeholders", () => {
    const docs = [{
      id: 9,
      title: "Approved case",
      content: "Full approved case narrative",
      docType: "case_study",
      isApproved: true,
      clientProjectName: "Public outreach",
      activityDescription: "Campaign",
      services: ["communications"],
      sourceUrl: "https://example.org/case",
    }];
    const [match] = matchRequirementsToKnowledge(
      [{ id: 1, category: "general", requirementText: "communications campaign experience" }],
      docs,
    );
    const matrix = buildEoiExperienceMatrix(match.sources);
    for (const label of ["Participation", "Period", "ONWRD role", "Country / region", "Caribbean relevance", "Citation permission", "Source"]) {
      assert.match(matrix, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
    assert.match(matrix, /\[NEEDS ONWRD INPUT: participation percentage\]/);
  });

  it("keeps retrieval approved-only and more than two complete experience records", () => {
    const docs = Array.from({ length: 4 }, (_, index) => ({
      id: index + 1,
      title: `Communications project ${index + 1}`,
      content: `communications media outreach complete narrative ${index + 1}`,
      docType: "case_study",
      isApproved: index !== 3,
    }));
    const [match] = matchRequirementsToKnowledge(
      [{ id: 1, category: "general", requirementText: "communications media outreach" }],
      docs,
    );
    assert.equal(match.sources.length, 3);
    assert.ok(match.sources.every((source) => source.excerpt.includes("complete narrative")));
  });

  it("keeps schema migration additive and legacy records nullable", async () => {
    const migration = await readFile(new URL("../app.ts", import.meta.url), "utf8");
    const knowledgeSchema = await readFile(new URL("../../../../lib/db/src/schema/knowledge-documents.ts", import.meta.url), "utf8");
    const routes = await readFile(new URL("../routes/opportunities.ts", import.meta.url), "utf8");
    const sections = await readFile(new URL("../routes/sections.ts", import.meta.url), "utf8");
    const workspace = await readFile(new URL("../../../proposal-generator/src/pages/proposals-workspace.tsx", import.meta.url), "utf8");
    assert.match(migration, /ADD COLUMN IF NOT EXISTS client_project_name/);
    assert.match(migration, /ADD COLUMN IF NOT EXISTS submission_type/);
    assert.match(knowledgeSchema, /clientProjectName: text\("client_project_name"\)/);
    assert.doesNotMatch(knowledgeSchema, /clientProjectName: text\("client_project_name"\)\.notNull/);
    assert.match(routes, /truncateToTokenBudget\(tender\.rawText \|\| tender\.description\)/);
    assert.match(workspace, /Generate with placeholders/);
    assert.match(workspace, /option value="eoi"/);
    assert.match(sections, /eoi_completeness_required/);
    assert.match(routes, /The PDF could not be read/);
    assert.match(routes, /OCR is not run automatically/);
  });
});
