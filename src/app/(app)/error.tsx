"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card grid gap-3">
      <p>Ma&apos;lumotni yuklab bo&apos;lmadi. Internetni tekshirib, qayta urinib ko&apos;ring.</p>
      <button className="btn" onClick={reset}>Qayta urinish</button>
    </div>
  );
}
