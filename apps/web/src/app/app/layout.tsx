import { redirect } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import { getSessionProfile } from "@/lib/data";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getSessionProfile();
  // Un compte tout neuf passe d'abord par l'onboarding.
  if (user && profile && profile.prefs.onboarded !== true) redirect("/bienvenue");
  return (
    <>
      {children}
      <AppNav />
    </>
  );
}
