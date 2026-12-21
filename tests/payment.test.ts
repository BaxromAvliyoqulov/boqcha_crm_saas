import { expect, it } from "vitest";
import { parseDecision, caption, type Payment } from "../src/lib/payment";

const id = "12acb099-0099-4100-88ab-12acb09999bb";
const q = {id:"1",from:{id:123},message:{message_id:10,chat:{type:"private",id:123}},data:"yes:"+id};
it("requires the linked private Telegram sender and chat",()=>{
  expect(parseDecision(q,"123")).toEqual({id,approve:true});
  expect(parseDecision({...q,data:"no:"+id},"123")).toEqual({id,approve:false});
  expect(parseDecision({...q,from:{id:456}},"123")).toBeNull();
  expect(parseDecision(q,"456")).toBeNull();
  expect(parseDecision({...q,data:"yes:other"},"123")).toBeNull();
  expect(parseDecision({...q,message:{...q.message,chat:{type:"group",id:123}}},"123")).toBeNull();
});
it("shows contact and verified payment details",()=>{
  const result = caption({id,phone:"+998 00 000 00 00",org_name:"QA",owner_name:"Example",plan_name:"Pro",days:30,price:199000} as Payment);
  expect(result).toContain("+998 00 000 00 00");
  expect(result).toContain("199 000");
});
