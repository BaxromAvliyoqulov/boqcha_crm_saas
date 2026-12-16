import Link from "next/link";
import { getSession } from "@/lib/auth";
import { signOut } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await getSession();
  const links =
    profile.role === "owner"
      ? [
          ["/", "Bosh sahifa"],
          ["/attendance", "Davomat"],
          ["/children", "Bolalar"],
          ["/groups", "Guruhlar"],
          ["/staff", "Tarbiyachilar"],
          ["/expenses", "Xarajatlar"],
          ["/reports", "Hisobotlar"],
        ]
      : [
          ["/attendance", "Davomat"],
          ["/children", "Bolalar"],
        ];
  return (
    <>
      <header className="border-b border-slate-200 bg-white print:hidden">
        <nav className="mx-auto flex max-w-4xl items-center gap-1 overflow-x-auto p-2 text-sm whitespace-nowrap">
          {links.map(([href, name]) => (
            <Link key={href} href={href} className="rounded-lg px-3 py-2 font-medium hover:bg-slate-100">
              {name}
            </Link>
          ))}
          <form action={signOut} className="ml-auto">
            <button className="btn-light">Chiqish</button>
          </form>
        </nav>
      </header>
      <main className="mx-auto grid max-w-4xl gap-4 p-4">{children}</main>
    </>
  );
}
