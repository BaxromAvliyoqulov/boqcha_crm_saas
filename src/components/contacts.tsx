export function Contacts({phone, username}: {phone:string; username:string}) {
  if (!phone && !username) return null;
  return <aside className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm print:hidden">
    <strong>Yordam kerakmi?</strong>
    {phone && <a className="font-semibold text-indigo-700 hover:underline" href={"tel:" + phone.replaceAll(" ","")}>{phone}</a>}
    {username && <a className="font-semibold text-indigo-700 hover:underline" target="_blank" rel="noopener noreferrer" href={"https://t.me/"+username}>Telegram · @{username}</a>}
  </aside>;
}
