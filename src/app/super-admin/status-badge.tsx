import { stateLabels, type SubscriptionState } from "@/lib/saas";

export function StatusBadge({ status }: { status: SubscriptionState }) {
  const colors = { active: "bg-emerald-100 text-emerald-800", trial: "bg-indigo-100 text-indigo-800", expired: "bg-red-100 text-red-800", suspended: "bg-amber-100 text-amber-800", pending: "bg-slate-100 text-slate-700" };
  return <span className={"inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold " + colors[status]}>{stateLabels[status]}</span>;
}

