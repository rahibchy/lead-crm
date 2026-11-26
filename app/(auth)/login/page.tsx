import { Suspense } from "react";
import Link from "@/components/link";
import { Card } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <Card className="p-6 space-y-4">
      <Suspense fallback={<div className="h-56" />}>
        <LoginForm />
      </Suspense>
      <p className="text-center text-sm">
        <Link href="/forgot-password" className="text-link hover:underline">
          Forgot password?
        </Link>
      </p>
    </Card>
  );
}
