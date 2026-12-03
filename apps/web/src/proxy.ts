import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "./lib/env";

/** Pages qui exigent un compte (SPEC §13.1 : la recherche reste ouverte aux anonymes). */
const PROTECTED = ["/app/profil", "/app/alertes", "/app/favoris", "/bienvenue", "/mot-de-passe/nouveau"];
const AUTH_PAGES = ["/connexion", "/inscription"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  // Rafraîchit le jeton si besoin ; getUser valide la session auprès de Supabase.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const redirectTo = (to: string, params?: Record<string, string>) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.search = "";
    for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
    const r = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    return r;
  };

  if (!user && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) {
    return redirectTo("/connexion", { suite: path });
  }
  if (user && AUTH_PAGES.includes(path)) {
    return redirectTo("/app");
  }
  return response;
}

export const config = {
  matcher: ["/app/:path*", "/bienvenue", "/connexion", "/inscription", "/mot-de-passe/:path*", "/auth/:path*"],
};
