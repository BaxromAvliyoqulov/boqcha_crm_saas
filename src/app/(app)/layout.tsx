import { AppNav } from "@/components/app-nav";
import { getSession } from "@/lib/auth";
import { signOut } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await getSession();
  return (
    <>
      <AppNav role={profile.role} name={profile.full_name} signOutAction={signOut} />
      <main className="mx-auto grid max-w-4xl gap-4 px-4 pt-4 pb-24 md:py-6">{children}</main>
    </>
  );
}
