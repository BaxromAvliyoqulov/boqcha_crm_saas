import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { getSession } from "@/lib/auth";
import { getBalances, listChildren, listGroups, photoUrls } from "@/lib/data";
import { money } from "@/lib/format";

export default async function ChildrenPage({ searchParams }: PageProps<"/children">) {
  const params = await searchParams;
  const q = String(params.q ?? "").trim().toLowerCase();
  const group = String(params.group ?? "");
  const show = String(params.show ?? "active");

  const { supabase } = await getSession();
  const [all, groups, balances] = await Promise.all([listChildren(supabase), listGroups(supabase), getBalances(supabase)]);
  const children = all.filter(
    (c) =>
      (show === "left" ? c.status === "left" : show === "debt" ? (balances.get(c.id)?.debt ?? 0) > 0 : c.status === "active") &&
      (!group || c.group_id === group) &&
      (!q || `${c.first_name} ${c.last_name} ${c.phone}`.toLowerCase().includes(q)),
  );
  const photos = await photoUrls(supabase, children.map((c) => c.photo_path));
  const groupName = new Map(groups.map((g) => [g.id, g.name]));

  return (
    <>
      <div className="flex items-center justify-between">
        <h1>Bolalar ({children.length})</h1>
        <Link href="/children/new" className="btn">+ Yangi bola</Link>
      </div>
      <form className="card grid gap-2 sm:grid-cols-4">
        <input className="input" name="q" defaultValue={q} placeholder="Ism yoki telefon" />
        <select className="input" name="group" defaultValue={group}>
          <option value="">Barcha guruhlar</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <select className="input" name="show" defaultValue={show}>
          <option value="active">Faol</option>
          <option value="debt">Qarzdorlar</option>
          <option value="left">Chiqarilgan</option>
        </select>
        <button className="btn-light">Qidirish</button>
      </form>
      <ul className="grid gap-2">
        {children.map((c) => {
          const b = balances.get(c.id);
          return (
            <li key={c.id}>
              <Link href={`/children/${c.id}`} className="card flex items-center gap-3 hover:bg-slate-50">
                <Avatar url={photos.get(c.photo_path ?? "")} name={c.first_name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.last_name} {c.first_name}</span>
                  <span className="text-sm text-slate-500">{groupName.get(c.group_id)} · {c.phone}</span>
                </span>
                {b && b.debt > 0 ? (
                  <span className="text-sm font-semibold text-red-700">Qarz: {money(b.debt)}</span>
                ) : b && b.current_due > 0 ? (
                  <span className="text-sm text-amber-700">Shu oy: {money(b.current_due)}</span>
                ) : (
                  <span className="text-sm text-green-700">To&apos;langan</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {!children.length && <p className="card">Hech kim topilmadi.</p>}
    </>
  );
}
