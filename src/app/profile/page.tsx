import { redirect } from "next/navigation";
import { ProfileView } from "@/components/ProfileView";
import { getUserProfile } from "@/lib/profile-repo";
import { isSupabaseAuthEnabled } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  if (!isSupabaseAuthEnabled()) {
    redirect("/");
  }

  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/profile");
  }

  const profile = await getUserProfile(user);
  return <ProfileView initialProfile={profile} />;
}
