import { cleanName, normalizeUzPhone, parseAmount, today } from "./format";

export const channels = { cash: "Naqd", card: "Karta", transfer: "O‘tkazma", unknown: "Ko‘rsatilmagan" };
export type Channel = keyof typeof channels;
export function validDay(day: string) {
  return /^\d{4}-\d\d-\d\d$/.test(day) && day >= "2000-01-01" && Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0,10) === day;
}
export function available(child:{ status:string; admitted_on:string; leave_start:string|null; leave_end:string|null }, day:string) {
  return child.status==="active" && day>=child.admitted_on && !(child.leave_start && child.leave_end && day>=child.leave_start && day<=child.leave_end);
}
export function childFields(raw:Record<string,string>, editing=false) {
  const first_name=cleanName(raw.first_name ?? ""), last_name=cleanName(raw.last_name ?? "");
  const phone=normalizeUzPhone(raw.phone ?? ""), second_phone=raw.second_phone ? normalizeUzPhone(raw.second_phone) : "";
  const monthly_fee=parseAmount(raw.monthly_fee || "0"), discount=parseAmount(raw.discount || "0");
  const opening_debt=parseAmount(raw.opening_debt || "0"), opening_credit=parseAmount(raw.opening_credit || "0");
  if (!first_name || !last_name) return "Ism va familiya kamida ikki harfdan iborat bo‘lsin.";
  if (!phone || second_phone===null) return "Telefon raqamini tekshiring.";
  if (!raw.group_id) return "Guruhni tanlang.";
  if (monthly_fee===null || discount===null || discount>monthly_fee) return "Badal yoki chegirma noto‘g‘ri.";
  if (opening_debt===null || opening_credit===null || (opening_credit && opening_debt)) return "Faqat qarz yoki avansdan birini kiriting.";
  const admitted_on=raw.admitted_on, first_bill=raw.first_bill+"-01";
  if (!editing && (!validDay(admitted_on) || !validDay(first_bill) || first_bill.slice(0,7)<admitted_on.slice(0,7))) return "Badal oyi qabul oyidan oldin bo‘lishi mumkin emas.";
  const leave_start=raw.leave_start||null, leave_end=raw.leave_end||null;
  if ((leave_start || leave_end) && (!leave_start || !leave_end || !validDay(leave_start) || !validDay(leave_end) || leave_start>leave_end)) return "Ta’til boshlanish va tugash sanalarini tekshiring.";
  return {first_name,last_name,phone,second_phone,monthly_fee,discount,opening_credit,opening_debt,group_id:raw.group_id,
    ...(editing ? {leave_start,leave_end} : {admitted_on,first_bill})};
}

export function financeRange(scope:string|undefined, value:string|undefined, now=today()) {
  const monthly=scope==="month";
  const start=value && validDay(value) && value<=now ? value : now;
  const period=monthly ? start.slice(0,7)+"-01" : start;
  const end=new Date(period+"T00:00:00Z");
  if (monthly) end.setUTCMonth(end.getUTCMonth()+1);
  else end.setUTCDate(end.getUTCDate()+1);
  return {scope:monthly?"month":"day",period,end:end.toISOString().slice(0,10)};
}
