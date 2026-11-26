import { Suspense } from "react";
import { LogoMark } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="dot-grid relative flex flex-1 items-center justify-center px-4 py-10">
      <p className="label-bracket absolute left-5 top-5 hidden sm:block">[ Trellis ]</p>
      <p className="label-bracket absolute right-5 top-5 hidden sm:block">[ B2B pipeline ]</p>
      <div className="w-full max-w-sm">
        <div className="mb-7 text-center">
          <LogoMark size={52} className="mx-auto mb-4" />
          <h1 className="text-[28px] font-medium tracking-[-0.01em]">Trellis</h1>
          <p className="label-caps mt-1.5 text-muted">Lead tracking</p>
        </div>
        <Suspense fallback={<div className="hairline h-72 animate-pulse rounded-xl bg-surface" />}>{children}</Suspense>
        <p className="label-bracket mt-6 text-center">[ invited teammates only ]</p>
      </div>
    </main>
  );
}
