"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { ArrowLeft, MailCheck, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { AuthCard, PillButton, RoundGlassButton, TextField } from "@anywhen/ui";
import { safeNextPath } from "@/lib/format";
import { createSupabaseBrowser } from "@/lib/supabase/client";

type ErrKey =
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "emailInvalid"
  | "weakPassword"
  | "alreadyRegistered"
  | "rateLimited"
  | "linkExpired";

function errorKey(e: AuthError): ErrKey | null {
  switch (e.code) {
    case "invalid_credentials":
      return "invalidCredentials";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "email_address_invalid":
    case "validation_failed":
      return "emailInvalid";
    case "weak_password":
      return "weakPassword";
    case "user_already_exists":
    case "email_exists":
      return "alreadyRegistered";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "rateLimited";
    case "otp_expired":
    case "flow_state_expired":
    case "flow_state_not_found":
      return "linkExpired";
    default:
      return e.status === 429 ? "rateLimited" : null;
  }
}

function useAuthUi() {
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fail = (e: AuthError) => {
    const k = errorKey(e);
    setError(k ? t(`errors.${k}`) : tc("errorGeneric"));
  };
  return { t, tc, pending, setPending, error, setError, fail };
}

function callbackUrl(next: string) {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

function BackButton() {
  const tc = useTranslations("common");
  const router = useRouter();
  return (
    <RoundGlassButton aria-label={tc("back")} onClick={() => router.back()}>
      <ArrowLeft aria-hidden />
    </RoundGlassButton>
  );
}

function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 px-4 py-3 text-[14px] text-danger">
      {children}
    </p>
  );
}

function Sent({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="status" className="rounded-lg border border-glass-border bg-bg-elevated p-6 text-center">
      <MailCheck className="mx-auto size-8 text-lime-400" aria-hidden />
      <h2 className="mt-3 font-display text-[20px] leading-[26px] font-medium">{title}</h2>
      <p className="mt-2 text-text-muted">{children}</p>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.300 5.300 0 0 1-2.300 3.500v2.900h3.700c2.200-2 3.400-5 3.400-8.500z" />
      <path fill="#34A853" d="M12 23.500c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3A11.500 11.500 0 0 0 12 23.500z" />
      <path fill="#FBBC05" d="M5.600 14.200a6.900 6.900 0 0 1 0-4.400v-3H1.800a11.500 11.500 0 0 0 0 10.400z" />
      <path fill="#EA4335" d="M12 5.100c1.700 0 3.200.6 4.400 1.700l3.300-3.300A11.500 11.500 0 0 0 1.800 6.800l3.800 3c.9-2.700 3.400-4.700 6.400-4.700z" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
      <path d="M16.400 12.600c0-2.300 1.900-3.400 2-3.500-1.100-1.600-2.800-1.800-3.400-1.800-1.400-.1-2.800.9-3.500.9s-1.900-.8-3.100-.8c-1.600 0-3.100.9-3.900 2.400-1.700 2.900-.4 7.200 1.200 9.500.8 1.100 1.700 2.400 3 2.400 1.200 0 1.700-.8 3.100-.8s1.900.8 3.100.8c1.300 0 2.100-1.200 2.900-2.300.9-1.300 1.300-2.600 1.300-2.700-.100 0-2.700-1-2.700-4.100zM14.100 5.800c.6-.8 1.100-1.900 1-3-.9 0-2.100.6-2.800 1.400-.6.7-1.100 1.800-1 2.900 1 .1 2.100-.5 2.800-1.300z" />
    </svg>
  );
}

/** Google / Apple : affichés mais inactifs tant que les identifiants OAuth ne sont pas créés. */
function SocialRow() {
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  return (
    <>
      <div className="my-6 flex items-center gap-4 text-[14px] text-text-muted">
        <span className="h-px flex-1 bg-line" aria-hidden />
        {t("orContinue")}
        <span className="h-px flex-1 bg-line" aria-hidden />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(["google", "apple"] as const).map((p) => (
          <PillButton
            key={p}
            type="button"
            variant="secondary"
            disabled
            aria-label={t("providerSoon", { provider: t(p) })}
            icon={p === "google" ? <GoogleIcon /> : <AppleIcon />}
            className="relative"
          >
            {t(p)}
            <span className="absolute -top-2 right-3 rounded-pill bg-bg-elevated px-2 text-[11px] leading-[18px] text-text-muted">
              {tc("soon")}
            </span>
          </PillButton>
        ))}
      </div>
    </>
  );
}

export function LoginForm() {
  const { t, pending, setPending, error, setError, fail } = useAuthUi();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNextPath(params.get("suite"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const linkError = params.get("erreur") === "lien" && !error && !sentTo;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending("password");
    const { error: err } = await createSupabaseBrowser().auth.signInWithPassword({ email, password });
    if (err) {
      setPending(null);
      return fail(err);
    }
    router.replace(next);
    router.refresh();
  }

  async function onMagicLink() {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError(t("errors.emailRequiredForLink"));
    setPending("magic");
    const { error: err } = await createSupabaseBrowser().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callbackUrl(next) },
    });
    setPending(null);
    if (err) return fail(err);
    setSentTo(email);
  }

  return (
    <AuthCard
      title={t("loginTitle")}
      subtitle={t("loginSubtitle")}
      topLeft={<BackButton />}
      footer={
        <>
          {t("noAccount")}{" "}
          <Link href="/inscription" className="font-medium text-text underline-offset-4 hover:underline">
            {t("toSignUp")}
          </Link>
        </>
      }
    >
      {sentTo ? (
        <Sent title={t("checkEmailTitle")}>{t("magicSent", { email: sentTo })}</Sent>
      ) : (
        <>
          <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
            {(error || linkError) && <FormError>{error ?? t("errors.linkExpired")}</FormError>}
            <TextField
              label={t("email")}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              placeholder={t("emailPlaceholder")}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label={t("password")}
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              showLabel={t("showPassword")}
              hideLabel={t("hidePassword")}
            />
            <div className="-mt-1 flex justify-end">
              <Link href="/mot-de-passe" className="py-2 text-[14px] text-text hover:underline">
                {t("forgotLink")}
              </Link>
            </div>
            <PillButton type="submit" fullWidth loading={pending === "password"} disabled={pending !== null} icon={<Sparkles className="size-5" aria-hidden />}>
              {t("signIn")}
            </PillButton>
          </form>
          <PillButton
            type="button"
            variant="secondary"
            fullWidth
            className="mt-3"
            onClick={onMagicLink}
            loading={pending === "magic"}
            disabled={pending !== null}
          >
            {t("magicLink")}
          </PillButton>
          <SocialRow />
        </>
      )}
    </AuthCard>
  );
}

export function SignupForm() {
  const { t, pending, setPending, error, setError, fail } = useAuthUi();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErr, setFieldErr] = useState<{ name?: string; password?: string }>({});
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const fe: typeof fieldErr = {};
    if (!name.trim()) fe.name = t("errors.nameRequired");
    if (password.length < 8) fe.password = t("errors.passwordTooShort");
    setFieldErr(fe);
    if (Object.keys(fe).length) return;

    setPending("signup");
    const { data, error: err } = await createSupabaseBrowser().auth.signUp({
      email,
      password,
      options: { data: { display_name: name.trim() }, emailRedirectTo: callbackUrl("/bienvenue") },
    });
    if (err) {
      setPending(null);
      return fail(err);
    }
    // Supabase masque les comptes existants : un utilisateur sans identité = e-mail déjà pris.
    if (data.user && data.user.identities?.length === 0) {
      setPending(null);
      return setError(t("errors.alreadyRegistered"));
    }
    if (data.session) {
      router.replace("/bienvenue");
      router.refresh();
      return;
    }
    setPending(null);
    setSentTo(email);
  }

  return (
    <AuthCard
      title={t("signupTitle")}
      subtitle={t("signupSubtitle")}
      topLeft={<BackButton />}
      footer={
        <>
          {t("haveAccount")}{" "}
          <Link href="/connexion" className="font-medium text-text underline-offset-4 hover:underline">
            {t("toSignIn")}
          </Link>
        </>
      }
    >
      {sentTo ? (
        <Sent title={t("checkEmailTitle")}>{t("confirmSent", { email: sentTo })}</Sent>
      ) : (
        <>
          <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
            {error && <FormError>{error}</FormError>}
            <TextField
              label={t("name")}
              name="name"
              autoComplete="name"
              placeholder={t("namePlaceholder")}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={fieldErr.name}
            />
            <TextField
              label={t("email")}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              placeholder={t("emailPlaceholder")}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label={t("password")}
              type="password"
              name="new-password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErr.password}
              hint={t("passwordHint")}
              showLabel={t("showPassword")}
              hideLabel={t("hidePassword")}
            />
            <PillButton type="submit" fullWidth loading={pending === "signup"} icon={<Sparkles className="size-5" aria-hidden />}>
              {t("signUp")}
            </PillButton>
          </form>
          <SocialRow />
        </>
      )}
    </AuthCard>
  );
}

export function ForgotForm() {
  const { t, pending, setPending, error, setError, fail } = useAuthUi();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending("reset");
    const { error: err } = await createSupabaseBrowser().auth.resetPasswordForEmail(email, {
      redirectTo: callbackUrl("/mot-de-passe/nouveau"),
    });
    setPending(null);
    if (err) return fail(err);
    setSentTo(email);
  }

  return (
    <AuthCard
      title={t("forgotTitle")}
      subtitle={t("forgotSubtitle")}
      topLeft={<BackButton />}
      footer={
        <>
          {t("haveAccount")}{" "}
          <Link href="/connexion" className="font-medium text-text underline-offset-4 hover:underline">
            {t("toSignIn")}
          </Link>
        </>
      }
    >
      {sentTo ? (
        <Sent title={t("checkEmailTitle")}>{t("resetSent", { email: sentTo })}</Sent>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
          {error && <FormError>{error}</FormError>}
          <TextField
            label={t("email")}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder={t("emailPlaceholder")}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <PillButton type="submit" fullWidth loading={pending === "reset"} icon={<Sparkles className="size-5" aria-hidden />}>
            {t("sendLink")}
          </PillButton>
        </form>
      )}
    </AuthCard>
  );
}

export function NewPasswordForm() {
  const { t, pending, setPending, error, setError, fail } = useAuthUi();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [fieldErr, setFieldErr] = useState<string | undefined>();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setFieldErr(t("errors.passwordTooShort"));
    setFieldErr(undefined);
    setPending("update");
    const { error: err } = await createSupabaseBrowser().auth.updateUser({ password });
    if (err) {
      setPending(null);
      return fail(err);
    }
    router.replace("/app");
    router.refresh();
  }

  return (
    <AuthCard title={t("newPasswordTitle")} subtitle={t("newPasswordSubtitle")}>
      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        {error && <FormError>{error}</FormError>}
        <TextField
          label={t("password")}
          type="password"
          name="new-password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErr}
          showLabel={t("showPassword")}
          hideLabel={t("hidePassword")}
        />
        <PillButton type="submit" fullWidth loading={pending === "update"}>
          {t("updatePassword")}
        </PillButton>
      </form>
    </AuthCard>
  );
}
