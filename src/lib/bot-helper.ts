type Message = {text?:string;chat?:{id:number;type:string};from?:{id:number;username?:string;first_name?:string;is_bot?:boolean}};

export function helperRequest(message: Message | undefined, owner: string) {
  const code = /^\/start (help_[a-f0-9]{32})$/.exec(message?.text ?? "")?.[1];
  if (!code || message?.chat?.type !== "private" || !message.from || message.from.is_bot ||
    message.from.id !== message.chat.id || String(message.chat.id) === owner) return null;
  const account = message.from.username ? "@" + message.from.username : message.from.first_name || "Telegram";
  return {code, chat:String(message.chat.id), account:account.replace(/[\r\n\u202a-\u202e\u2066-\u2069]/g,"").slice(0,70)};
}
