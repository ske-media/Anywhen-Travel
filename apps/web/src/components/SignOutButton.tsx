"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { PillButton } from "@anywhen/ui";
import { createSupabaseBrowser } from "@/lib/supabase/client";

export function SignOutButton({ label }: { label: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <PillButton
      type="button"
      variant="secondary"
      fullWidth
      loading={pending}
      icon={<LogOut className="size-5" aria-hidden />}
      onClick={async () => {
        setPending(true);
        await createSupabaseBrowser().auth.signOut();
        router.replace("/");
        router.refresh();
      }}
    >
      {label}
    </PillButton>
  );
}
