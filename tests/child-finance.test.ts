import {describe,it,expect} from "vitest";
import {childFields,available,financeRange,validDay} from "../src/lib/child-finance";

const base={first_name:"Ali",last_name:"Valiyev",phone:"901234567",group_id:"g",
  admitted_on:"2027-01-04",first_bill:"2027-01",monthly_fee:"500 000",discount:"50 000",opening_credit:"100000"};

describe("January intake and financial cutoffs",()=>{
  it("validates the first fee independently from the admission day",()=>{
    expect(childFields(base)).toMatchObject({first_bill:"2027-01-01",admitted_on:"2027-01-04",monthly_fee:500000,discount:50000,opening_credit:100000});
    const invalid:Record<string,string>[]=[{first_bill:"2026-12"},{admitted_on:"2027-02-30"},{discount:"550000"},{opening_debt:"1"},{second_phone:"998"}];
    for(const change of invalid){
      expect(typeof childFields({...base,...change})).toBe("string");
    }
    expect(validDay("2027-02-29")).toBe(false);
    expect(validDay("2028-02-29")).toBe(true);
  });
  it("does not show future or absent children as attending",()=>{
    const child={...base,status:"active",leave_start:"2027-01-10",leave_end:"2027-01-15"};
    expect(["03","04","10","15","16"].map(day=>available(child,"2027-01-"+day))).toEqual([false,true,false,false,true]);
  });
  it("uses exclusive end dates across the year boundary",()=>{
    expect(financeRange("day","2026-12-31","2027-01-04").end).toBe("2027-01-01");
    expect(financeRange("month","2026-12-28","2027-01-04")).toEqual({scope:"month",period:"2026-12-01",end:"2027-01-01"});
  });
});
