import { describe, expect, it } from "vitest";
import { companyCreateSchema, companyFiltersSchema } from "./company";
import { applyMapping, importRowSchema } from "./lead-import";
import { COMPANY_TYPE_VALUES } from "@/types/company";
import { VANESSA_SYSTEM_PREAMBLE } from "@/lib/ai/context-builder";

describe("industry-neutral CRM", () => {
  it("accepts every business category, including legacy logistics", () => {
    for (const company_type of COMPANY_TYPE_VALUES) {
      expect(companyCreateSchema.safeParse({ name: "Example Ltd", company_type, industry: "Custom sector" }).success).toBe(true);
      expect(companyFiltersSchema.safeParse({ companyType: company_type }).success).toBe(true);
    }
  });
  it("allows an arbitrary sector without specialist fields", () => {
    expect(companyCreateSchema.parse({ name: "Studio", industry: "Architecture", country: "India" }).industry).toBe("Architecture");
  });
  it("imports a product company and keeps an unknown industry instead of discarding it", () => {
    const mapped = applyMapping({ Name: "Acme", Type: "Products", Sector: "Consumer goods" }, { name: "Name", company_type: "Type", industry: "Sector" });
    expect(importRowSchema.parse(mapped)).toMatchObject({ company_type: "products", industry: "Consumer goods", fleet_size: null });
    expect(importRowSchema.parse(applyMapping({Name: "Firm", Type: "Architecture"}, {name: "Name", company_type: "Type"}))).toMatchObject({company_type: "other", industry: "Architecture"});
  });
  it("does not assume what an unknown seller sells", () => {
    expect(VANESSA_SYSTEM_PREAMBLE).toContain("Never assume the seller offers recruitment, logistics");
    expect(VANESSA_SYSTEM_PREAMBLE).not.toContain("Amazon DSPs");
  });
});
