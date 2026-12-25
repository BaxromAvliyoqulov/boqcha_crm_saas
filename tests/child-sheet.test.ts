import {it,expect} from "vitest";
import {childTemplate,parseSheet} from "../src/lib/child-sheet";

it("imports a real XLSX, preserving both contacts, date and advance",async()=>{
  const book=await childTemplate();
  book.worksheets[0].addRow(["Ali","Valiyev","Gul","901234567","911234567","2027-01-04","2027-01",500000,25000,0,150000]);
  const file=await book.xlsx.writeBuffer();
  expect(await parseSheet(file,["Gul"])).toMatchObject([{phone:"901234567",second_phone:"911234567",first_bill:"2027-01",opening_credit:"150000"}]);
  expect(await parseSheet(file,["Other"])).toMatch(/Guruh/);
});
