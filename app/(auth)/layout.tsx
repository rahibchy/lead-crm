import { Suspense } from "react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-lg font-bold text-white">L</div>
          <h1 className="text-xl font-semibold">Leads CRM</h1>
        </div>
        <Suspense fallback={<div className="h-72 animate-pulse rounded-xl border border-border bg-surface" />}>
          {children}
        </Suspense>
      </div>
    </main>
  );
}
