// Shown instantly while a logged-in page streams in (also makes navigation feel instant).
export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-48 animate-pulse rounded-md bg-zinc-200" />
      <div className="h-32 animate-pulse rounded-xl bg-zinc-100" />
      <div className="h-32 animate-pulse rounded-xl bg-zinc-100" />
    </div>
  );
}
