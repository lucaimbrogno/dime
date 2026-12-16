import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { isSupabaseAuthEnabled } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  if (!isSupabaseAuthEnabled()) {
    redirect("/");
  }

  const params = await searchParams;
  const user = await getCurrentUser();
  if (user) {
    const next =
      params.next && params.next.startsWith("/") && !params.next.startsWith("//")
        ? params.next
        : "/";
    redirect(next);
  }

  return (
    <LoginForm
      nextPath={params.next ?? "/"}
      initialError={params.error ?? null}
    />
  );
}
