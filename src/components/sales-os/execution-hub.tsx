"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, CheckSquare, ShieldCheck, Plus, Check } from "lucide-react";
import {
  createMeeting,
  createTask,
  updateMeetingStatus,
  type ExecutionHubData,
} from "@/actions/activities";
import { updateActionItemStatus } from "@/actions/search";
import { updatePromiseStatus } from "@/actions/memory";
import { COMMON_TIMEZONES, formatDateRegional, formatDateTimeRegional } from "@/lib/intl/format";
import { meetingInstant, meetingLocalTime } from "@/lib/intl/meeting-time";
import { MEETING_TYPE_LABELS } from "@/types/sales-os";

type ExecutionTab = "meetings" | "tasks" | "promises";

interface ExecutionHubProps {
  initialData: ExecutionHubData;
  companies: { id: string; name: string }[];
  contacts: { id: string; label: string }[];
  deals: { id: string; title: string }[];
  defaultTimezone: string;
  initialTab?: string;
}

export function ExecutionHub({
  initialData,
  companies,
  contacts,
  deals,
  defaultTimezone,
  initialTab,
}: ExecutionHubProps) {
  const router = useRouter();
  const [tab, setTab] = useState<ExecutionTab>(
    initialTab === "tasks" || initialTab === "promises" ? initialTab : "meetings"
  );
  const [data, setData] = useState(initialData);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // New meeting state
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingType, setMeetingType] = useState("discovery");
  const [meetingStartsAt, setMeetingStartsAt] = useState(() => {
    const d = new Date(Date.now() + 24 * 3600_000);
    return meetingLocalTime(d, defaultTimezone || "UTC");
  });
  const [meetingTimezone, setMeetingTimezone] = useState(defaultTimezone || "UTC");
  const [meetingLink, setMeetingLink] = useState("");
  const [meetingCompanyId, setMeetingCompanyId] = useState("");
  const [meetingContactId, setMeetingContactId] = useState("");
  const [meetingDealId, setMeetingDealId] = useState("");
  const [meetingAgenda, setMeetingAgenda] = useState("");

  // New task state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskPriority, setTaskPriority] = useState("2");
  const [taskCompanyId, setTaskCompanyId] = useState("");
  const [taskContactId, setTaskContactId] = useState("");
  const [taskDealId, setTaskDealId] = useState("");

  function handleCreateMeeting(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      let isoStart: string;
      try { isoStart = meetingInstant(meetingStartsAt, meetingTimezone); }
      catch (err) { setErrorMsg(err instanceof Error ? err.message : "Invalid meeting time"); return; }
      const res = await createMeeting({
        title: meetingTitle,
        meeting_type: meetingType,
        starts_at: isoStart,
        timezone: meetingTimezone,
        location_or_link: meetingLink || null,
        company_id: meetingCompanyId || null,
        contact_id: meetingContactId || null,
        deal_id: meetingDealId || null,
        agenda: meetingAgenda || null,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      const compName = companies.find((c) => c.id === res.data.company_id)?.name ?? null;
      const contName = contacts.find((c) => c.id === res.data.contact_id)?.label ?? null;
      const dealTitle = deals.find((d) => d.id === res.data.deal_id)?.title ?? null;

      setData((prev) => ({
        ...prev,
        meetings: [
          { ...res.data, company_name: compName, contact_name: contName, deal_title: dealTitle },
          ...prev.meetings,
        ],
      }));
      setMeetingTitle("");
      setMeetingLink("");
      setMeetingAgenda("");
      router.refresh();
    });
  }

  function handleMeetingStatus(id: string, status: "completed" | "canceled" | "no_show") {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await updateMeetingStatus(id, status);
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setData((prev) => ({
        ...prev,
        meetings: prev.meetings.map((m) => (m.id === id ? { ...m, status } : m)),
      }));
      router.refresh();
    });
  }

  function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await createTask({
        title: taskTitle,
        due_date: taskDue || null,
        priority: Number(taskPriority) || 3,
        company_id: taskCompanyId || null,
        contact_id: taskContactId || null,
        deal_id: taskDealId || null,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setData((prev) => ({
        ...prev,
        tasks: [
          {
            id: res.data.id,
            title: taskTitle,
            description: null,
            due_date: taskDue || null,
            status: "pending",
            priority: Number(taskPriority) || 3,
            action_type: "follow_up",
            company_id: taskCompanyId || null,
            contact_id: taskContactId || null,
            deal_id: taskDealId || null,
            company_name: companies.find((c) => c.id === taskCompanyId)?.name ?? null,
            contact_name: contacts.find((c) => c.id === taskContactId)?.label ?? null,
          },
          ...prev.tasks,
        ],
      }));
      setTaskTitle("");
      setTaskDue("");
      router.refresh();
    });
  }

  function handleCompleteTask(taskId: string) {
    startTransition(async () => {
      const res = await updateActionItemStatus(taskId, "completed");
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, status: "completed" } : t)),
      }));
      router.refresh();
    });
  }

  function handleFulfillPromise(promiseId: string) {
    startTransition(async () => {
      const res = await updatePromiseStatus(promiseId, "fulfilled");
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setData((prev) => ({
        ...prev,
        promises: prev.promises.map((p) =>
          p.id === promiseId ? { ...p, status: "fulfilled" } : p
        ),
      }));
      router.refresh();
    });
  }

  const tabs: { key: ExecutionTab; label: string; icon: typeof Calendar }[] = [
    { key: "meetings", label: `Meetings & Appointments (${data.meetings.length})`, icon: Calendar },
    {
      key: "tasks",
      label: `Tasks & Follow-ups (${data.tasks.filter((t) => t.status !== "completed").length})`,
      icon: CheckSquare,
    },
    {
      key: "promises",
      label: `Promise Guardian (${data.promises.filter((p) => p.status === "outstanding").length})`,
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
                tab === t.key
                  ? "bg-accent-primary text-white"
                  : "text-text-secondary hover:bg-surface hover:text-text-primary"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-xs text-danger">
          {errorMsg}
        </div>
      )}

      {/* Meetings */}
      {tab === "meetings" && (
        <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
          <form
            onSubmit={handleCreateMeeting}
            className="space-y-3 rounded-xl border border-border bg-surface p-5 text-xs"
          >
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Schedule Meeting / Appointment
            </h2>
            <div>
              <label className="mb-1 block font-medium text-text-secondary">Title *</label>
              <input
                required
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                placeholder="e.g., Proposal walkthrough or Intake consultation"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-text-secondary">Type</label>
                <select
                  value={meetingType}
                  onChange={(e) => setMeetingType(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
                >
                  {Object.entries(MEETING_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-text-secondary">Timezone</label>
                <select
                  value={meetingTimezone}
                  onChange={(e) => setMeetingTimezone(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-text-primary"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium text-text-secondary">Date &amp; Time *</label>
              <input
                type="datetime-local"
                required
                value={meetingStartsAt}
                onChange={(e) => setMeetingStartsAt(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-text-primary"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-text-secondary">Location or Link</label>
              <input
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="https://meet... or Office address"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                value={meetingCompanyId}
                onChange={(e) => setMeetingCompanyId(e.target.value)}
                aria-label="Company"
                className="rounded-lg border border-border bg-background px-2 py-2 text-xs text-text-primary"
              >
                <option value="">Company (opt)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={meetingContactId}
                onChange={(e) => setMeetingContactId(e.target.value)}
                aria-label="Customer or Contact"
                className="rounded-lg border border-border bg-background px-2 py-2 text-xs text-text-primary"
              >
                <option value="">Customer (opt)</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={meetingDealId}
                onChange={(e) => setMeetingDealId(e.target.value)}
                aria-label="Deal"
                className="rounded-lg border border-border bg-background px-2 py-2 text-xs text-text-primary"
              >
                <option value="">Deal (opt)</option>
                {deals.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-text-secondary">Agenda</label>
              <textarea
                rows={2}
                value={meetingAgenda}
                onChange={(e) => setMeetingAgenda(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Schedule Meeting
            </button>
          </form>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-5">
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Upcoming &amp; Recent Appointments
            </h2>
            {data.meetings.length === 0 ? (
              <p className="text-xs text-text-secondary">No meetings scheduled yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.meetings.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-xs">
                    <div>
                      <p className="text-sm font-semibold text-text-primary">{m.title}</p>
                      <p className="mt-0.5 font-mono text-text-secondary tabular-nums">
                        {formatDateTimeRegional(m.starts_at, m.timezone)} ({m.timezone}) ·{" "}
                        {MEETING_TYPE_LABELS[m.meeting_type] ?? m.meeting_type} ·{" "}
                        <span className="uppercase">{m.status}</span>
                      </p>
                      <p className="mt-0.5 text-text-secondary">
                        {[m.company_name, m.contact_name, m.deal_title, m.location_or_link]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {m.agenda && <p className="mt-1 text-text-primary">{m.agenda}</p>}
                    </div>
                    {m.status === "scheduled" && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleMeetingStatus(m.id, "completed")}
                          className="rounded border border-[#15572E]/25 bg-[#DDF3E4] px-2.5 py-1 font-medium text-[#15572E] hover:border-[#15572E]"
                        >
                          Mark Completed
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMeetingStatus(m.id, "canceled")}
                          className="rounded border border-border bg-background px-2.5 py-1 text-text-secondary hover:text-danger"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tasks & Follow-ups */}
      {tab === "tasks" && (
        <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
          <form
            onSubmit={handleCreateTask}
            className="space-y-3 rounded-xl border border-border bg-surface p-5 text-xs"
          >
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Add Activity / Follow-up
            </h2>
            <div>
              <label className="mb-1 block font-medium text-text-secondary">Task Title *</label>
              <input
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g., Send revised pricing quote"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-text-secondary">Due Date</label>
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-text-primary"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-text-secondary">Priority</label>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
                >
                  <option value="1">P1 — Urgent</option>
                  <option value="2">P2 — High</option>
                  <option value="3">P3 — Normal</option>
                  <option value="4">P4 — Low</option>
                </select>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                value={taskCompanyId}
                onChange={(e) => setTaskCompanyId(e.target.value)}
                aria-label="Company"
                className="rounded-lg border border-border bg-background px-2 py-2 text-xs text-text-primary"
              >
                <option value="">Company (opt)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={taskContactId}
                onChange={(e) => setTaskContactId(e.target.value)}
                aria-label="Customer"
                className="rounded-lg border border-border bg-background px-2 py-2 text-xs text-text-primary"
              >
                <option value="">Customer (opt)</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={taskDealId}
                onChange={(e) => setTaskDealId(e.target.value)}
                aria-label="Deal"
                className="rounded-lg border border-border bg-background px-2 py-2 text-xs text-text-primary"
              >
                <option value="">Deal (opt)</option>
                {deals.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create Task
            </button>
          </form>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-5">
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Tasks &amp; Follow-up Queue
            </h2>
            {data.tasks.length === 0 ? (
              <p className="text-xs text-text-secondary">No tasks recorded.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.tasks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <div>
                      <p
                        className={`text-sm font-medium ${
                          t.status === "completed"
                            ? "text-text-secondary line-through"
                            : "text-text-primary"
                        }`}
                      >
                        {t.title}
                      </p>
                      <p className="mt-0.5 text-text-secondary">
                        P{t.priority}
                        {t.due_date ? ` · Due ${formatDateRegional(t.due_date)}` : ""}
                        {t.company_name ? ` · ${t.company_name}` : ""}
                        {t.contact_name ? ` · ${t.contact_name}` : ""}
                      </p>
                    </div>
                    {t.status !== "completed" ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleCompleteTask(t.id)}
                        className="inline-flex items-center gap-1 rounded border border-border bg-background px-2.5 py-1 font-medium text-text-primary hover:border-[#15572E] hover:bg-[#DDF3E4] hover:text-[#15572E]"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Complete
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-[#15572E]">Done</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Promise Guardian */}
      {tab === "promises" && (
        <div className="rounded-xl border border-border bg-surface p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-text-primary">
                Promise Guardian
              </h2>
              <p className="text-xs text-text-secondary">
                Commitments made by your team and expectations set by customers across processed calls and emails.
              </p>
            </div>
            <Link
              href="/process"
              className="text-xs font-medium text-accent-primary hover:underline"
            >
              Process Conversation →
            </Link>
          </div>
          {data.promises.length === 0 ? (
            <p className="text-xs text-text-secondary">
              No promises captured yet. Process a call, meeting, or chat to extract commitments automatically.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {data.promises.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <p className="text-sm font-medium text-text-primary">{p.text}</p>
                    <p className="mt-0.5 text-text-secondary">
                      {p.direction === "made" ? "Promise we made" : "Promise they made"} ·{" "}
                      {p.status}
                      {p.due_date ? ` · Due ${formatDateRegional(p.due_date)}` : ""}
                      {p.company_name ? ` · ${p.company_name}` : ""}
                      {p.contact_name ? ` · ${p.contact_name}` : ""}
                    </p>
                  </div>
                  {p.status === "outstanding" ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleFulfillPromise(p.id)}
                      className="inline-flex items-center gap-1 rounded border border-[#15572E]/25 bg-[#DDF3E4] px-3 py-1 font-medium text-[#15572E] hover:border-[#15572E]"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Mark Fulfilled
                    </button>
                  ) : (
                    <span className="font-semibold capitalize text-[#15572E]">{p.status}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
