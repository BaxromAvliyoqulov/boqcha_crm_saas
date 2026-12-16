import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { env } from "./env";

export async function createClient() {
  const store = await cookies();
  return createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Component ichida cookie yozib bo'lmaydi; proxy.ts yangilaydi.
        }
      },
    },
  });
}

/** RLS'ni chetlab o'tadi. Faqat egasi ekanligi tekshirilgandan keyin ishlating. */
export function createAdmin() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY sozlanmagan");
  return createAdminClient(env.url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
