import { Suspense } from "react";
import { NewPasswordForm } from "@/components/AuthForms";

export default function Page() {
  return (
    <Suspense>
      <NewPasswordForm />
    </Suspense>
  );
}
