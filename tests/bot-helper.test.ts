import { it, expect } from "vitest";
import { helperRequest } from "../src/lib/bot-helper";

const code = "help_" + "a".repeat(32);
const message = {text:"/start " + code,from:{id:42,username:"example"},chat:{id:42,type:"private"}};
it("accepts an explicit helper command from a separate private chat",()=>{
  expect(helperRequest(message,"11")).toEqual({code,chat:"42",account:"@example"});
});
it("ignores regular messages, bots, other senders, the owner and groups",()=>{
  expect(helperRequest(message,"42")).toBeNull();
  expect(helperRequest({...message,from:{id:43}},"11")).toBeNull();
  expect(helperRequest({...message,from:{id:42,is_bot:true}},"11")).toBeNull();
  expect(helperRequest({...message,chat:{id:42,type:"group"}},"11")).toBeNull();
  expect(helperRequest({...message,text:"/start"},"11")).toBeNull();
});
