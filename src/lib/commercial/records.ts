import { asDate, asNumber } from "./db";
import type { ProposalStatus } from "./engine";

export interface ProposalRecord {
  id: string;
  deal_id: string | null;
  company_id: string | null;
  contact_id: string | null;
  number: string;
  revision_number: number;
  revision_of: string | null;
  title: string;
  status: ProposalStatus;
  currency: string;
  tax_rate: number;
  discount_kind: "none" | "percent" | "amount";
  discount_value: number;
  subtotal_cents: number;
  discount_cents: number;
  tax_cents: number;
  total_cents: number;
  valid_until: string | null;
  notes: string | null;
  share_token: string;
  share_revoked_at: string | null;
  sent_at: string | null;
  accepted_at: string | null;
  declined_at: string | null;
  client_name: string | null;
  created_at: string;
}

export interface ProposalLineRecord {
  id: string;
  proposal_id: string;
  sort_order: number;
  description: string;
  quantity: number;
  unit_price_cents: number;
  line_cents: number;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function normalizeProposal(row: Record<string, unknown>): ProposalRecord {
  const kind = row.discount_kind === "percent" || row.discount_kind === "amount" ? row.discount_kind : "none";
  const status = row.status;
  const safeStatus: ProposalStatus =
    status === "sent" || status === "accepted" || status === "declined" || status === "superseded" || status === "expired"
      ? status
      : "draft";
  return {
    id: String(row.id),
    deal_id: text(row.deal_id),
    company_id: text(row.company_id),
    contact_id: text(row.contact_id),
    number: String(row.number ?? ""),
    revision_number: asNumber(row.revision_number, 1),
    revision_of: text(row.revision_of),
    title: String(row.title ?? ""),
    status: safeStatus,
    currency: String(row.currency ?? "USD"),
    tax_rate: asNumber(row.tax_rate),
    discount_kind: kind,
    discount_value: asNumber(row.discount_value),
    subtotal_cents: asNumber(row.subtotal_cents),
    discount_cents: asNumber(row.discount_cents),
    tax_cents: asNumber(row.tax_cents),
    total_cents: asNumber(row.total_cents),
    valid_until: asDate(row.valid_until),
    notes: text(row.notes),
    share_token: String(row.share_token ?? ""),
    share_revoked_at: text(row.share_revoked_at),
    sent_at: text(row.sent_at),
    accepted_at: text(row.accepted_at),
    declined_at: text(row.declined_at),
    client_name: text(row.client_name),
    created_at: String(row.created_at ?? ""),
  };
}

export function normalizeLine(row: Record<string, unknown>): ProposalLineRecord {
  return {
    id: String(row.id),
    proposal_id: String(row.proposal_id),
    sort_order: asNumber(row.sort_order),
    description: String(row.description ?? ""),
    quantity: asNumber(row.quantity),
    unit_price_cents: asNumber(row.unit_price_cents),
    line_cents: asNumber(row.line_cents),
  };
}
