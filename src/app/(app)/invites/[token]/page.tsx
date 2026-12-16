import { redirect } from "next/navigation";
import Link from "next/link";
import { acceptWorkspaceInviteAction } from "@/actions/billing";

export const dynamic = "force-dynamic";

export default async function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await acceptWorkspaceInviteAction(token);

  if (result.success) {
    redirect("/dashboard?invite=accepted");
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="rounded-[20px] border border-border bg-surface p-8 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-primary">
          Workspace Invitation
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold text-text-primary">
          Unable to join workspace
        </h1>
        <p className="mt-2 text-sm text-text-secondary">{result.error}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/dashboard"
            className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            Go to Command Center
          </Link>
        </div>
      </div>
    </div>
  );
}
