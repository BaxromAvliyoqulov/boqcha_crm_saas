import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center justify-items-center gap-4 px-4 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-2xl font-bold text-indigo-600">
        404
      </span>
      <h1>Sahifa topilmadi</h1>
      <p className="text-sm text-slate-500">
        Kiritilgan manzil mavjud emas yoki ko&apos;chirilgan bo&apos;lishi mumkin.
      </p>
      <Link href="/" className="btn">Bosh sahifaga qaytish</Link>
    </main>
  );
}

