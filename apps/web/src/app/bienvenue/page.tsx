import { redirect } from "next/navigation";
import { Onboarding } from "@/components/Onboarding";
import { getClusterAirports, getSessionProfile } from "@/lib/data";

export default async function WelcomePage() {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user || !profile) redirect("/connexion?suite=/bienvenue");
  const airports = await getClusterAirports(supabase, profile.home_cluster ?? "gva");
  return <Onboarding userId={user.id} profile={profile} airports={airports} />;
}
