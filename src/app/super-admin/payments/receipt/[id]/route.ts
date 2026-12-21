import { requirePlatformAdmin } from "@/lib/saas";
import { createAdmin } from "@/lib/supabase/server";

export async function GET(_: Request, ctx: RouteContext<"/super-admin/payments/receipt/[id]">) {
  await requirePlatformAdmin();
  const {id} = await ctx.params;
  const {data} = await createAdmin().from("saas_payments").select("receipt").eq("id",id).maybeSingle();
  if (!data) return new Response(null,{status:404});
  return new Response(Buffer.from(data.receipt,"base64"),{headers:{"Content-Type":"image/jpeg","Cache-Control":"private, no-store"}});
}
