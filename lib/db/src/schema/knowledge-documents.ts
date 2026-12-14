import { pgTable, text, serial, timestamp, boolean, date, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const knowledgeDocumentsTable = pgTable("knowledge_documents", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  docType: text("doc_type").notNull().default("capability"),
  isApproved: boolean("is_approved").notNull().default(false),
  sourceUrl: text("source_url"),
  tags: text("tags").notNull().default("[]"),
  clientProjectName: text("client_project_name"),
  activityDescription: text("activity_description"),
  services: text("services"),
  startDate: date("start_date"),
  endDate: date("end_date"),
  country: text("country"),
  region: text("region"),
  participationPercentage: numeric("participation_percentage", { precision: 5, scale: 2 }),
  deliveryRole: text("delivery_role"),
  responsibilityLevel: text("responsibility_level"),
  contractValue: text("contract_value"),
  referenceContact: text("reference_contact"),
  caribbeanRelevance: boolean("caribbean_relevance"),
  caribbeanRelevanceDetail: text("caribbean_relevance_detail"),
  publicCitationPermission: boolean("public_citation_permission"),
  corporateDocumentKind: text("corporate_document_kind"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertKnowledgeDocumentSchema = createInsertSchema(knowledgeDocumentsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertKnowledgeDocument = z.infer<typeof insertKnowledgeDocumentSchema>;
export type KnowledgeDocument = typeof knowledgeDocumentsTable.$inferSelect;
