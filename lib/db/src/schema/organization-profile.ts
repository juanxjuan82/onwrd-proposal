import { pgTable, integer, text, timestamp } from "drizzle-orm/pg-core";

/** One editable ONWRD identity record used to fill procurement submissions. */
export const organizationProfileTable = pgTable("organization_profile", {
  id: integer("id").primaryKey().default(1),
  legalName: text("legal_name"),
  authorizedRepresentative: text("authorized_representative"),
  businessAddress: text("business_address"),
  telephone: text("telephone"),
  contactEmail: text("contact_email"),
  incorporationCountry: text("incorporation_country"),
  idbMemberCountry: text("idb_member_country"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type OrganizationProfile = typeof organizationProfileTable.$inferSelect;
