import Link from "next/link";
import { Login } from "@/components/login";

export default function SuperAdminLoginPage() {
  return <Login platform><Link href="/login" className="text-center text-sm font-medium text-slate-600">Bog‘cha hisobiga kirish</Link></Login>;
}
