export default function AppWorkspaceLoading() {
  return (
    <div
      className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-6"
      aria-busy="true"
      aria-label="Loading workspace view"
    >
      <div className="space-y-2">
        <div className="h-4 w-32 rounded bg-surface-elevated" />
        <div className="h-8 w-64 rounded bg-surface-elevated" />
        <div className="h-4 w-96 max-w-full rounded bg-surface-elevated" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-32 rounded-2xl border border-border bg-surface p-5"
          >
            <div className="h-4 w-28 rounded bg-surface-elevated" />
            <div className="mt-4 h-7 w-20 rounded bg-surface-elevated" />
            <div className="mt-3 h-3 w-40 rounded bg-surface-elevated" />
          </div>
        ))}
      </div>
    </div>
  );
}
