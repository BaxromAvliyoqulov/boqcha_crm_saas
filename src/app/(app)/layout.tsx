import { Support } from "@/components/support";
import { AppNav } from "@/components/app-nav";
import { getSession } from "@/lib/auth";
import { signOut } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile, access } = await getSession();
  return (
    <>
      <AppNav userId={profile.id} role={profile.role} access={access} name={profile.full_name} signOutAction={signOut} />
      <div className="md:pl-60 print:pl-0">
        <main className="mx-auto grid w-full max-w-[1600px] animate-[fade-up_0.25s_ease-out] gap-4 px-4 pt-4 pb-28 md:gap-6 md:px-8 md:py-7 print:max-w-none print:gap-3 print:p-0">{children}<Support /></main>
      </div>
    </>
  );
}
