import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/supabase/env";

// Faqat sessiyani yangilaydi va kirmaganlarni /login ga yuboradi.
// Haqiqiy ruxsat tekshiruvi sahifalarda va bazadagi RLS'da.
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/api/telegram") return NextResponse.next();
  let response = NextResponse.next({ request });
  const platformPath = request.nextUrl.pathname.startsWith("/super-admin");
  const loginPath = platformPath ? "/super-admin-login" : "/login";
  const onLogin = request.nextUrl.pathname === "/login" || request.nextUrl.pathname === "/super-admin-login";
  if (!env.url || !env.key) {
    return onLogin ? response : NextResponse.redirect(new URL(loginPath, request.url));
  }

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (!data && !onLogin) return NextResponse.redirect(new URL(loginPath, request.url));
  return response;
}

export const config = { matcher: ["/((?!_next/|models/|icons/|manifest\\.webmanifest|sw\\.js|favicon\\.ico).*)"] };
