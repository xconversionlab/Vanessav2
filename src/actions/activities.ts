"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { meetingCreateSchema } from "@/lib/validators/sales-os";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { Meeting } from "@/types/sales-os";

const uuidSchema = z.string().uuid("Invalid identifier");

const taskCreateSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  due_date: z.string().trim().max(32).nullable().optional(),
  priority: z.coerce.number().int().min(1).max(5).default(3),
  action_type: z.string().trim().max(60).default("follow_up"),
  company_id: z.string().uuid().nullable().optional(),
  contact_id: z.string().uuid().nullable().optional(),
  deal_id: z.string().uuid().nullable().optional(),
});

export interface ExecutionHubData {
  meetings: (Meeting & {
    company_name: string | null;
    contact_name: string | null;
    deal_title: string | null;
  })[];
  tasks: {
    id: string;
    title: string;
    description: string | null;
    due_date: string | null;
    status: string;
    priority: number;
    action_type: string | null;
    company_id: string | null;
    contact_id: string | null;
    deal_id: string | null;
    company_name: string | null;
    contact_name: string | null;
  }[];
  promises: {
    id: string;
    direction: string;
    text: string;
    status: string;
    due_date: string | null;
    company_id: string | null;
    contact_id: string | null;
    deal_id: string | null;
    company_name: string | null;
    contact_name: string | null;
  }[];
}

export async function getExecutionHubData(): Promise<ActionResult<ExecutionHubData>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const [meetingsRes, tasksRes, promisesRes, companiesRes, contactsRes, dealsRes] =
    await Promise.all([
      supabase
        .from("meetings")
        .select("*")
        .eq("user_id", user.id)
        .order("starts_at", { ascending: true })
        .limit(100),
      supabase
        .from("action_items")
        .select("*")
        .eq("user_id", user.id)
        .in("status", ["pending", "overdue", "completed"])
        .order("status", { ascending: false })
        .order("due_date", { ascending: true })
        .limit(120),
      supabase
        .from("promises")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.from("companies").select("id, name").eq("user_id", user.id),
      supabase.from("contacts").select("id, first_name, last_name").eq("user_id", user.id),
      supabase.from("deals").select("id, title").eq("user_id", user.id),
    ]);

  if ([meetingsRes, tasksRes, promisesRes, companiesRes, contactsRes, dealsRes].some((result) => result.error)) return fail("Couldn’t load complete activity data.", "DATABASE_ERROR");
  const companyNames = new Map((companiesRes.data ?? []).map((c) => [c.id, c.name]));
  const contactNames = new Map(
    (contactsRes.data ?? []).map((c) => [
      c.id,
      [c.first_name, c.last_name].filter(Boolean).join(" "),
    ])
  );
  const dealTitles = new Map((dealsRes.data ?? []).map((d) => [d.id, d.title]));

  return ok({
    meetings: (meetingsRes.data ?? []).map((m) => ({
      ...m,
      company_name: m.company_id ? (companyNames.get(m.company_id) ?? null) : null,
      contact_name: m.contact_id ? (contactNames.get(m.contact_id) ?? null) : null,
      deal_title: m.deal_id ? (dealTitles.get(m.deal_id) ?? null) : null,
    })),
    tasks: (tasksRes.data ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      due_date: t.due_date,
      status: t.status,
      priority: t.priority,
      action_type: t.action_type,
      company_id: t.company_id,
      contact_id: t.contact_id,
      deal_id: t.deal_id,
      company_name: t.company_id ? (companyNames.get(t.company_id) ?? null) : null,
      contact_name: t.contact_id ? (contactNames.get(t.contact_id) ?? null) : null,
    })),
    promises: (promisesRes.data ?? []).map((p) => ({
      id: p.id,
      direction: p.direction,
      text: p.text,
      status: p.status,
      due_date: p.due_date,
      company_id: p.company_id,
      contact_id: p.contact_id,
      deal_id: p.deal_id,
      company_name: p.company_id ? (companyNames.get(p.company_id) ?? null) : null,
      contact_name: p.contact_id ? (contactNames.get(p.contact_id) ?? null) : null,
    })),
  });
}

export async function createMeeting(input: unknown): Promise<ActionResult<Meeting>> {
  const parsed = meetingCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid meeting input", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const d = parsed.data;
  try { new Intl.DateTimeFormat("en", { timeZone: d.timezone }); } catch { return fail("Invalid meeting timezone.", "VALIDATION_ERROR"); }
  if (!Number.isFinite(Date.parse(d.starts_at)) || (d.ends_at && (!Number.isFinite(Date.parse(d.ends_at)) || Date.parse(d.ends_at) <= Date.parse(d.starts_at)))) return fail("Invalid meeting start or end time.", "VALIDATION_ERROR");
  const { data, error } = await supabase
    .from("meetings")
    .insert({
      user_id: user.id,
      title: d.title,
      meeting_type: d.meeting_type,
      starts_at: d.starts_at,
      ends_at: d.ends_at ?? null,
      timezone: d.timezone,
      location_or_link: d.location_or_link ?? null,
      company_id: d.company_id ?? null,
      contact_id: d.contact_id ?? null,
      deal_id: d.deal_id ?? null,
      agenda: d.agenda ?? null,
      notes: d.notes ?? null,
      status: d.status,
      outcome: d.outcome ?? null,
    })
    .select("*")
    .single();

  if (error || !data) return fail("Couldn't schedule meeting.", "DATABASE_ERROR");

  revalidatePath("/activities");
  revalidatePath("/dashboard");
  return ok(data);
}

export async function updateMeetingStatus(
  id: string,
  status: "scheduled" | "completed" | "canceled" | "no_show",
  outcome?: string
): Promise<ActionResult<Meeting>> {
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid meeting id", "VALIDATION_ERROR");

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("meetings")
    .update({ status, ...(outcome ? { outcome } : {}) })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error || !data) return fail("Couldn't update meeting.", "DATABASE_ERROR");

  revalidatePath("/activities");
  revalidatePath("/dashboard");
  return ok(data);
}

export async function createTask(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = taskCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid task fields", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const d = parsed.data;
  const { data, error } = await supabase
    .from("action_items")
    .insert({
      user_id: user.id,
      title: d.title,
      description: d.description ?? null,
      due_date: d.due_date || null,
      priority: d.priority,
      action_type: d.action_type,
      company_id: d.company_id ?? null,
      contact_id: d.contact_id ?? null,
      deal_id: d.deal_id ?? null,
      status: "pending",
      source: "manual",
    })
    .select("id")
    .single();

  if (error || !data) return fail("Couldn't create task.", "DATABASE_ERROR");

  revalidatePath("/activities");
  revalidatePath("/dashboard");
  return ok(data);
}
