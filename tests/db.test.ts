import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

// Supabase'ning auth/storage sxemalarining minimal nusxasi.
const STUB = `
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, encrypted_password text);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth, storage to authenticated;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit int, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable
  as $$ select string_to_array(name, '/') $$;
`;

const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const [ORG, ORG2, OWNER, TEACHER, OWNER2, G1, G2, KID1, KID2] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id);

let db: PGlite;

async function as<T = Record<string, unknown>>(uid: string, sql: string): Promise<T[]> {
  await db.exec(`set test.uid = '${uid}'; set role authenticated;`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role; reset test.uid;");
  }
}
const admin = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows;
const balance = async (kid: string) =>
  (await as(OWNER, `select debt::int, current_due::int, advance::int from child_balances where child_id='${kid}'`))[0];

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(readFileSync("supabase/migrations/20261217000000_init.sql", "utf8"));
  await db.exec(`
    insert into auth.users values ('${OWNER}'), ('${TEACHER}'), ('${OWNER2}');
    insert into organizations (id, name) values ('${ORG}', 'A'), ('${ORG2}', 'B');
    insert into profiles (id, org_id, role, full_name, login) values
      ('${OWNER}', '${ORG}', 'owner', 'Ega', 'ega'),
      ('${TEACHER}', '${ORG}', 'teacher', 'Opa', 'opa'),
      ('${OWNER2}', '${ORG2}', 'owner', 'Ega2', 'ega2');
    insert into groups (id, org_id, name) values ('${G1}', '${ORG}', 'G1'), ('${G2}', '${ORG}', 'G2');
    insert into group_staff values ('${G1}', '${TEACHER}');
    insert into children (id, org_id, group_id, first_name, last_name, monthly_fee) values
      ('${KID1}', '${ORG}', '${G1}', 'Ali', 'V', 500),
      ('${KID2}', '${ORG}', '${G2}', 'Vali', 'A', 700);
  `);
  await db.exec(`insert into expenses(org_id,amount,category) values ('${ORG}',123,'Avvalgi toifa')`);
  await db.exec(readFileSync("supabase/migrations/20261220000000_expense_management.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261221000000_staff_management.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261222000000_access_roles.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261223000000_saas_admin.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261224000000_plan_entitlements.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261225000000_upgrade_requests.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261226000000_billing.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261227000000_bot_helpers.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261228000000_account_recovery.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261229000000_child_finance.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261230000000_saas_operations.sql", "utf8"));
}, 60_000);

describe("ruxsatlar", () => {
  it("tarbiyachi faqat o'z guruhini ko'radi", async () => {
    expect(await as(TEACHER, "select id from children")).toEqual([{ id: KID1 }]);
  });
  it("boshqa bog'cha hech narsa ko'rmaydi", async () => {
    expect(await as(OWNER2, "select id from children")).toEqual([]);
    expect(await as(OWNER2, "select * from child_balances")).toEqual([]);
    expect(await as(OWNER2, "select * from payments")).toEqual([]);
  });
  it("tarbiyachi o'z guruhiga bola qo'sha oladi, boshqasiga yo'q", async () => {
    const insert = (g: string) =>
      as(TEACHER, `insert into children (org_id, group_id, first_name, last_name) values ('${ORG}','${g}','N','M') returning id`);
    await expect(insert(G1)).resolves.toHaveLength(1);
    await expect(insert(G2)).rejects.toThrow(/row-level security/);
  });
  it("tarbiyachi badalni o'zgartira olmaydi va xarajat ko'rmaydi", async () => {
    expect(await as(TEACHER, `update children set monthly_fee = 1 where id='${KID1}' returning id`)).toEqual([]);
    await as(OWNER, `insert into expenses (org_id, amount, category) values ('${ORG}', 10, 'oziq')`);
    expect(await as(TEACHER, "select * from expenses")).toEqual([]);
  });
  it("to'lov faqat ruxsat bilan", async () => {
    const pay = () => as(TEACHER, `insert into payments (child_id, amount) values ('${KID1}', 1) returning id`);
    await expect(pay()).rejects.toThrow(/row-level security/);
    await db.exec(`update profiles set can_take_payments = true,access_role_id=(select id from access_roles where system_key='teacher_payments' and org_id='${ORG}') where id='${TEACHER}'`);
    await expect(pay()).resolves.toHaveLength(1);
    await db.exec(`delete from payments where child_id='${KID1}'`);
  });
  it("davomat bir kunda bir marta, tarbiyachi faqat bugunga yozadi", async () => {
    const mark = (kid: string, date = "public.local_today()") =>
      as(TEACHER, `insert into attendance (child_id, method, date) values ('${kid}','face',${date})`);
    await mark(KID1);
    await expect(mark(KID1)).rejects.toThrow(/duplicate/);
    await expect(mark(KID2)).rejects.toThrow(/row-level security/);
    await expect(mark(KID1, "public.local_today() - 1")).rejects.toThrow(/row-level security/);
  });
  it("tizimga kirmagan odam hech narsa o'qiy olmaydi", async () => {
    await db.exec("set role anon");
    await expect(db.query("select * from children")).rejects.toThrow(/permission denied/);
    await db.exec("reset role");
  });
});

describe("badal va qarz", () => {
  it("joriy oy badali qarz emas", async () => {
    expect(await balance(KID1)).toEqual({ debt: 0, current_due: 500, advance: 0 });
  });
  it("o'tgan oylar to'lanmasa qarz bo'ladi, to'lov avval eski qarzni yopadi", async () => {
    await db.exec(`update children set billing_from = (current_period() - interval '2 month')::date where id='${KID1}'`);
    await as(OWNER, "select ensure_charges()");
    expect(await balance(KID1)).toEqual({ debt: 1000, current_due: 500, advance: 0 });
    await as(OWNER, `insert into payments (child_id, amount) values ('${KID1}', 1200)`);
    expect(await balance(KID1)).toEqual({ debt: 0, current_due: 300, advance: 0 });
    await as(OWNER, `insert into payments (child_id, amount) values ('${KID1}', 400)`);
    expect(await balance(KID1)).toEqual({ debt: 0, current_due: 0, advance: 100 });
  });
  it("badal o'zgarsa yozilgan oylar o'zgarmaydi", async () => {
    await as(OWNER, `update children set monthly_fee = 900 where id='${KID1}'`);
    const rows = await admin(`select distinct amount::int from charges where child_id='${KID1}'`);
    expect(rows).toEqual([{ amount: 500 }]);
  });
  it("badal keyin kiritilsa joriy oyga qo'llanadi", async () => {
    await db.exec(`update children set monthly_fee = 0 where id='${KID2}';
      update charges set amount = 0 where child_id='${KID2}'`);
    await as(OWNER, `update children set monthly_fee = 800 where id='${KID2}'`);
    expect(await balance(KID2)).toEqual({ debt: 0, current_due: 800, advance: 0 });
  });
  it("chiqarilgan bolaning yuz ma'lumoti o'chadi, tarix qoladi", async () => {
    await db.exec(`insert into child_faces (child_id, embedding) values ('${KID2}', array_fill(0.1, array[128])::real[])`);
    await as(OWNER, `update children set status = 'left' where id='${KID2}'`);
    expect(await admin(`select * from child_faces where child_id='${KID2}'`)).toEqual([]);
    expect(await admin(`select * from charges where child_id='${KID2}'`)).toHaveLength(1);
  });
  it("to'lovlar audit jurnaliga yoziladi", async () => {
    const rows = await as(OWNER, "select * from audit_log where table_name = 'payments'");
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe("rasm yo'li", () => {
  const set = (uid: string, kid: string, path: string) => as(uid, `select set_child_photo('${kid}', '${path}')`);
  it("faqat o'z guruhidagi bolaga va to'g'ri yo'l bilan", async () => {
    await expect(set(TEACHER, KID1, `${ORG}/${KID1}/a.jpg`)).resolves.toBeDefined();
    await expect(set(TEACHER, KID1, `${ORG2}/${KID1}/a.jpg`)).rejects.toThrow(/not allowed/);
    await expect(set(TEACHER, KID2, `${ORG}/${KID2}/a.jpg`)).rejects.toThrow(/not allowed/);
    await expect(set(OWNER2, KID1, `${ORG2}/${KID1}/a.jpg`)).rejects.toThrow(/not allowed/);
  });
});

describe("himoyalangan ustunlar va o'chirish", () => {
  it("ilova billing_from va photo_path ni to'g'ridan-to'g'ri yoza olmaydi", async () => {
    await expect(as(OWNER, `update children set billing_from = '2000-01-01' where id='${KID1}'`)).rejects.toThrow(/permission denied/);
    await expect(as(TEACHER, `insert into children (org_id, group_id, first_name, last_name, photo_path)
      values ('${ORG}','${G1}','A','B','x')`)).rejects.toThrow(/permission denied/);
  });
  it("to'lov va davomat qilgan tarbiyachini o'chirsa tarix qoladi", async () => {
    await db.exec(`insert into payments (child_id, amount, received_by) values ('${KID1}', 5, '${TEACHER}')`);
    await db.exec(`delete from auth.users where id='${TEACHER}'`);
    expect(await admin(`select received_by from payments where child_id='${KID1}' and amount=5`)).toEqual([{ received_by: null }]);
    expect((await admin(`select 1 from attendance where child_id='${KID1}'`)).length).toBe(1);
  });
  it("egasi qaytgan bolaga oradagi oylarni hisoblamaydi", async () => {
    await db.exec(`update children set billing_from = (current_period() - interval '3 month')::date where id='${KID2}';
      delete from charges where child_id='${KID2}'`);
    await as(OWNER, `update children set status = 'active' where id='${KID2}'`);
    const rows = await admin(`select (period = current_period()) as now from charges where child_id='${KID2}'`);
    expect(rows).toEqual([{ now: true }]);
  });
  it("eski qarz (1970-01-01) child_balances da qarz bo'lib ko'rinadi", async () => {
    await db.exec(`insert into charges (child_id, period, amount) values ('${KID2}', '1970-01-01', 250000)`);
    const rows = await as(OWNER, `select debt from child_balances where child_id='${KID2}'`);
    expect(rows).toEqual([{ debt: 250000 }]);
  });
});

describe("SaaS xarajatlar va maosh", () => {
  const E1 = id(100);
  const E2 = id(101);
  const R1 = id(102);
  const CUSTOM = id(103);
  const OTHER = id(104);
  const NEW_TEACHER = id(105);
  let salaryDue: string;
  let salaryDue2: string;
  let recurringDue: string;
  let category: string;

  beforeAll(async () => {
    const categories = await as<{ id: string }>(OWNER, "select id from expense_categories where name='Kommunal'");
    category = categories[0].id;
    await db.exec(`
      insert into employees(id,org_id,full_name,position,monthly_salary,pay_day,starts_month)
      values ('${E1}','${ORG}','Xodim A','Oshpaz',3000000,31,current_period()),
             ('${E2}','${ORG}','Xodim B','Farrosh',2000000,10,current_period()),
             ('${OTHER}','${ORG2}','Boshqa xodim','Oshpaz',1000000,1,current_period());
      insert into recurring_expenses(id,org_id,category_id,name,monthly_amount,due_day,starts_month)
      values ('${R1}','${ORG}','${category}','Elektr',120000,31,current_period());
    `);
    await as(OWNER, "select ensure_expense_dues()");
    const dues = await as<{ id: string; employee_id: string | null; recurring_id: string | null }>(OWNER, "select id,employee_id,recurring_id from expense_dues");
    salaryDue = dues.find((d) => d.employee_id === E1)!.id;
    salaryDue2 = dues.find((d) => d.employee_id === E2)!.id;
    recurringDue = dues.find((d) => d.recurring_id === R1)!.id;
  });

  const balanceFor = async (due: string) =>
    (await as(OWNER, `select expected::int,paid::int,remaining::int from expense_due_balances where id='${due}'`))[0];
  const pay = (uid: string, ids: string[], amount: number | null, request: number) =>
    as(uid, `select pay_expense_dues(array[${ids.map((v) => `'${v}'`).join(",")}]::uuid[], ${amount ?? "null"}, local_today(), 'test', '${id(request)}')`);

  it("har tenantga toifalar beriladi va o'zi boshqaradi", async () => {
    expect(await as(OWNER, "select count(*)::int as count from expense_categories where org_id <> '" + ORG + "'")).toEqual([{ count: 0 }]);
    expect(await as(OWNER2, "select count(*)::int as count from expense_categories")).toEqual([{ count: 9 }]);
    await as(OWNER, `insert into expense_categories(org_id,name) values ('${ORG}','Dori-darmon')`);
    expect(await as(OWNER2, "select id from expense_categories where name='Dori-darmon'")).toEqual([]);
    expect(await as(OWNER, "select id from expense_categories where name='Avvalgi toifa'")).toHaveLength(1);
    expect(await as(OWNER, "select category_id from expenses where category='Avvalgi toifa'")).toEqual(
      await as(OWNER, "select id as category_id from expense_categories where name='Avvalgi toifa'"));
    await expect(as(OWNER, `insert into expense_categories(org_id,name) values ('${ORG2}','Noqonuniy')`)).rejects.toThrow(/row-level security/);
    await expect(as(OWNER, `insert into expense_categories(org_id,name) values ('${ORG}','dori-DARMON')`)).rejects.toThrow(/duplicate/);
  });

  it("keyin ochilgan bog'chada ham boshlang'ich toifalar bo'ladi", async () => {
    await db.exec(`insert into organizations(id,name) values ('${CUSTOM}','Yangi bogcha')`);
    expect(await admin(`select count(*)::int as count from expense_categories where org_id='${CUSTOM}'`)).toEqual([{ count: 9 }]);
    expect(await admin(`select count(*)::int as count from expense_categories where org_id='${CUSTOM}' and kind='salary'`)).toEqual([{ count: 1 }]);
  });

  it("bolalar tarbiyachisi avtomatik xodim bo'ladi, kirish hisobi o'chsa tarix saqlanadi", async () => {
    await db.exec(`insert into auth.users values ('${NEW_TEACHER}');
      insert into profiles(id,org_id,role,full_name,login) values ('${NEW_TEACHER}','${ORG}','teacher','Yangi opa','new-teacher')`);
    const rows = await as<{ id: string }>(OWNER, `select id from employees where profile_id='${NEW_TEACHER}'`);
    expect(rows).toHaveLength(1);
    await as(OWNER, `update employees set monthly_salary=1800000 where id='${rows[0].id}'`);
    await as(OWNER, "select ensure_expense_dues()");
    await db.exec(`delete from auth.users where id='${NEW_TEACHER}'`);
    expect(await as(OWNER, `select active,profile_id from employees where id='${rows[0].id}'`)).toEqual([{ active: true, profile_id: null }]);
    expect(await as(OWNER, `select expected::int from expense_dues where employee_id='${rows[0].id}'`)).toEqual([{ expected: 1800000 }]);
  });

  it("xodim va doimiy to'lov boshqa tenantga o'tmaydi", async () => {
    expect(await as(OWNER, `select id from employees where id='${OTHER}'`)).toEqual([]);
    expect(await as(OWNER2, `select id from expense_dues where id='${salaryDue}'`)).toEqual([]);
    await expect(pay(OWNER2, [salaryDue], null, 110)).rejects.toThrow(/not allowed/);
    await expect(as(OWNER2, `insert into recurring_expenses(org_id,category_id,name,monthly_amount,due_day) values ('${ORG2}','${category}','X',1,1)`)).rejects.toThrow(/category unavailable/);
    await expect(as(OWNER, `insert into expenses(org_id,category,category_id,due_id,amount) values ('${ORG}','Test','${category}','${salaryDue}',10)`)).rejects.toThrow(/permission denied/);
  });

  it("qo'lda xarajat qayta yuborilsa bir marta yoziladi", async () => {
    const request = id(120);
    const add = (uid: string) => as(uid, `select add_manual_expense('${category}',5000,local_today(),'Test', '${request}')`);
    await add(OWNER);
    await add(OWNER);
    await expect(add(OWNER2)).rejects.toThrow(/category unavailable/);
    expect(await as(OWNER, `select count(*)::int as count, sum(amount)::int as total from expenses where request_id='${request}'`)).toEqual([{ count: 1, total: 5000 }]);
  });


  it("oylik majburiyatlar qayta yuklashda takrorlanmaydi va oy oxiri moslanadi", async () => {
    await as(OWNER, "select ensure_expense_dues()");
    await as(OWNER, "select ensure_expense_dues()");
    expect(await as(OWNER, `select count(*)::int as count from expense_dues where employee_id='${E1}'`)).toEqual([{ count: 1 }]);
    expect(await as(OWNER, `select (due_on = (period + interval '1 month - 1 day')::date) as valid from expense_dues where id='${recurringDue}'`)).toEqual([{ valid: true }]);
    expect(await balanceFor(salaryDue)).toEqual({ expected: 3000000, paid: 0, remaining: 3000000 });
    expect(await as(OWNER, `select id from expenses where due_id='${salaryDue}'`)).toEqual([]);
  });

  it("avans, qayta urinish, ortiqcha to'lovni bloklash va birgalikda to'lash", async () => {
    await pay(OWNER, [salaryDue], 1000000, 111);
    await pay(OWNER, [salaryDue], 1000000, 111);
    expect(await balanceFor(salaryDue)).toEqual({ expected: 3000000, paid: 1000000, remaining: 2000000 });
    await expect(pay(OWNER, [salaryDue], 2000001, 112)).rejects.toThrow(/exceeds remaining/);
    await expect(pay(OWNER, [salaryDue, id(999)], null, 113)).rejects.toThrow(/not allowed/);
    expect(await balanceFor(salaryDue)).toEqual({ expected: 3000000, paid: 1000000, remaining: 2000000 });
    await pay(OWNER, [salaryDue, salaryDue2], null, 114);
    await pay(OWNER, [salaryDue, salaryDue2], null, 114);
    expect(await balanceFor(salaryDue)).toEqual({ expected: 3000000, paid: 3000000, remaining: 0 });
    expect(await balanceFor(salaryDue2)).toEqual({ expected: 2000000, paid: 2000000, remaining: 0 });
    expect(await as(OWNER, `select sum(amount)::int as total from expenses where due_id in ('${salaryDue}','${salaryDue2}')`)).toEqual([{ total: 5000000 }]);
  });

  it("to'langan maoshni saqlaydi va xarajat bekor qilinsa qoldiq tiklanadi", async () => {
    await expect(as(OWNER, `update expenses set amount=1 where due_id='${salaryDue}'`)).rejects.toThrow(/linked expense/);
    await as(OWNER, `update employees set monthly_salary=3500000 where id='${E1}'`);
    expect(await balanceFor(salaryDue)).toEqual({ expected: 3000000, paid: 3000000, remaining: 0 });
    await as(OWNER, `delete from expenses where due_id='${salaryDue}' and request_id='${id(111)}'`);
    expect(await balanceFor(salaryDue)).toEqual({ expected: 3000000, paid: 2000000, remaining: 1000000 });
  });

  it("doimiy to'lov miqdorini joriy oy uchun sozlash, to'lash va tarix", async () => {
    await as(OWNER, `select adjust_expense_due('${recurringDue}',150000)`);
    await pay(OWNER, [recurringDue], 100000, 115);
    await expect(as(OWNER, `select adjust_expense_due('${recurringDue}',90000)`)).rejects.toThrow(/amount below paid/);
    await pay(OWNER, [recurringDue], null, 116);
    expect(await balanceFor(recurringDue)).toEqual({ expected: 150000, paid: 150000, remaining: 0 });
    await as(OWNER, `update recurring_expenses set monthly_amount=175000, active=false where id='${R1}'`);
    expect(await balanceFor(recurringDue)).toEqual({ expected: 150000, paid: 150000, remaining: 0 });
    await as(OWNER, `update expense_categories set active=false where id='${category}'`);
    expect(await as(OWNER, `select category from expenses where due_id='${recurringDue}' limit 1`)).toEqual([{ category: "Kommunal" }]);
  });

  it("maxfiy maosh jadvallari tarbiyachi uchun o'qilmaydi", async () => {
    const teacher = id(106);
    await db.exec(`insert into auth.users values ('${teacher}'); insert into profiles(id,org_id,role,full_name,login) values ('${teacher}','${ORG}','teacher','T','finance-teacher')`);
    for (const table of ["employees", "expense_categories", "expense_dues", "expense_due_balances", "recurring_expenses", "expenses"]) {
      expect(await as(teacher, "select * from " + table)).toEqual([]);
    }
    await expect(as(teacher, "select ensure_expense_dues()")).rejects.toThrow(/not allowed/);
    await expect(pay(teacher, [salaryDue], null, 117)).rejects.toThrow(/not allowed/);
  });
});

describe("xodim lavozimi va tizim ruxsatlari", () => {
  const STAFF = id(200);
  const LOGIN = id(201);
  const OTHER_GROUP = id(202);
  const CUSTOM_POS = id(203);
  const ORG3 = id(204);
  const BAD_LOGIN = id(205);
  let position: string;

  beforeAll(async () => {
    const rows = await as<{ id: string }>(OWNER, "select id from employee_positions where name='Oshpaz'");
    position = rows[0].id;
    await db.exec(`
      insert into auth.users(id) values ('${LOGIN}'),('${BAD_LOGIN}');
      insert into groups(id,org_id,name) values ('${OTHER_GROUP}','${ORG2}','Boshqa bogcha');
      insert into employee_positions(id,org_id,name) values ('${CUSTOM_POS}','${ORG}','Musiqa rahbari');
      insert into employees(id,org_id,full_name,position,position_id,monthly_salary,pay_day,starts_month)
      values ('${STAFF}','${ORG}','Sinov xodimi','Oshpaz','${position}',2000000,25,current_period());
    `);
    await as(OWNER, "select ensure_expense_dues()");
  });

  it("lavozimlar tenantga mos va yangi bog'chada avtomatik yaratiladi", async () => {
    expect(await as(OWNER, "select id from employee_positions where name='Musiqa rahbari'")).toHaveLength(1);
    expect(await as(OWNER2, "select id from employee_positions where name='Musiqa rahbari'")).toEqual([]);
    expect(await as(OWNER2, "select id from employee_positions where name='Tarbiyachi'")).toHaveLength(1);
    await db.exec(`insert into organizations(id,name) values ('${ORG3}','Yangi test org')`);
    expect(await admin(`select count(*)::int as count from employee_positions where org_id='${ORG3}'`)).toEqual([{count:15}]);
    await expect(as(OWNER2, `insert into employees(org_id,full_name,position,position_id) values ('${ORG2}','Xodim','Oshpaz','${position}')`)).rejects.toThrow(/position unavailable/);
  });

  it("lavozim almashtiriladi, nomi sinxronlashadi, arxivdagi avvalgi lavozim saqlanadi", async () => {
    await as(OWNER, `update employees set position_id='${CUSTOM_POS}' where id='${STAFF}'`);
    expect(await as(OWNER, `select position from employees where id='${STAFF}'`)).toEqual([{position:"Musiqa rahbari"}]);
    await as(OWNER, `update employee_positions set name='Musiqa o\'qituvchisi' where id='${CUSTOM_POS}'`.replace("o'qituvchisi", "o''qituvchisi"));
    expect(await as(OWNER, `select position from employees where id='${STAFF}'`)).toEqual([{position:"Musiqa o'qituvchisi"}]);
    await as(OWNER, `update employee_positions set active=false where id='${CUSTOM_POS}'`);
    await expect(as(OWNER, `insert into employees(org_id,full_name,position,position_id) values ('${ORG}','Yangi xodim','Test','${CUSTOM_POS}')`)).rejects.toThrow(/position unavailable/);
    await as(OWNER, `update employees set monthly_salary=2100000 where id='${STAFF}'`);
    expect(await as(OWNER, `select position_id from employees where id='${STAFF}'`)).toEqual([{position_id:CUSTOM_POS}]);
  });

  it("attach RPC faqat serverga ochiq, boshqa tenant guruhi bo'lsa butun tranzaksiya qaytariladi", async () => {
    const attach = (login: string, group: string) => `select attach_staff_account('${ORG}','${STAFF}','${login}','staff-account',false,array['${group}']::uuid[])`;
    await expect(as(OWNER, attach(LOGIN,G1))).rejects.toThrow(/permission denied/);
    await expect(db.query(attach(BAD_LOGIN, OTHER_GROUP))).rejects.toThrow(/invalid groups/);
    expect(await admin(`select profile_id from employees where id='${STAFF}'`)).toEqual([{profile_id:null}]);
    expect(await admin(`select id from profiles where id='${BAD_LOGIN}'`)).toEqual([]);
  });

  it("xodimga login berilganda bitta xodim qoladi, maosh tarixi o'zgarmaydi va guruhga kira oladi", async () => {
    const before = await admin(`select count(*)::int as count from employees where org_id='${ORG}'`);
    await db.query(`select attach_staff_account('${ORG}','${STAFF}','${LOGIN}','staff-account',false,array['${G1}']::uuid[])`);
    expect(await admin(`select count(*)::int as count from employees where org_id='${ORG}'`)).toEqual(before);
    expect(await as(OWNER, `select profile_id,monthly_salary::int from employees where id='${STAFF}'`)).toEqual([{profile_id:LOGIN,monthly_salary:2100000}]);
    expect(await as(OWNER, `select expected::int from expense_dues where employee_id='${STAFF}'`)).toEqual([{expected:2000000}]);
    expect(await as(LOGIN, "select id from groups")).toEqual([{id:G1}]);
    expect(await as(LOGIN, "select * from employees")).toEqual([]);
    await expect(db.query(`select attach_staff_account('${ORG}','${STAFF}','${BAD_LOGIN}','duplicate',false,array[]::uuid[])`)).rejects.toThrow(/employee unavailable/);
  });

  it("rol va guruhlar o'zgarishi atomik va faqat egasi amalga oshiradi", async () => {
    const set = (uid: string, enabled: boolean, pay: boolean, group: string) =>
      as(uid, `select set_staff_access('${STAFF}',${enabled},${pay},array['${group}']::uuid[])`);
    await expect(set(LOGIN,true,true,G2)).rejects.toThrow(/not allowed/);
    await expect(set(OWNER2,true,true,OTHER_GROUP)).rejects.toThrow(/employee unavailable/);
    await expect(set(OWNER,true,true,OTHER_GROUP)).rejects.toThrow(/invalid groups/);
    expect(await as(LOGIN, "select id from groups")).toEqual([{id:G1}]);
    expect(await as(LOGIN, "select private.can_pay() as allowed")).toEqual([{allowed:false}]);
    await set(OWNER,true,true,G2);
    expect(await as(LOGIN, "select id from groups")).toEqual([{id:G2}]);
    expect(await as(LOGIN, "select private.can_pay() as allowed")).toEqual([{allowed:true}]);
    await set(OWNER,false,false,G1);
    expect(await as(LOGIN, "select id from groups")).toEqual([]);
    expect(await as(LOGIN, "select id from organizations")).toEqual([]);
    expect(await as(LOGIN, "select private.can_pay() as allowed")).toEqual([{allowed:false}]);
    expect(await admin(`select group_id from group_staff where profile_id='${LOGIN}'`)).toEqual([{group_id:G2}]);
    await set(OWNER,true,false,G2);
  });

  it("xodim ismi profilga sinxron, arxivlash mavjud sessiya huquqlarini yopadi", async () => {
    await as(OWNER, `update employees set full_name='Yangilangan xodim' where id='${STAFF}'`);
    expect(await admin(`select full_name from profiles where id='${LOGIN}'`)).toEqual([{full_name:"Yangilangan xodim"}]);
    await as(OWNER, `update employees set active=false where id='${STAFF}'`);
    expect(await as(LOGIN,"select id from groups")).toEqual([]);
    expect(await admin(`select access_enabled from profiles where id='${LOGIN}'`)).toEqual([{access_enabled:false}]);
    await expect(as(OWNER, `select set_staff_access('${STAFF}',true,true,array['${G1}']::uuid[])`)).rejects.toThrow(/employee unavailable/);
    await as(OWNER, `update employees set active=true where id='${STAFF}'`);
    expect(await as(LOGIN,"select id from groups")).toEqual([]);
    await as(OWNER, `select set_staff_access('${STAFF}',true,false,array['${G1}']::uuid[])`);
    expect(await as(LOGIN,"select id from groups")).toEqual([{id:G1}]);
  });

  it("login hisobi o'chirilsa xodim va maosh tarixi saqlanadi", async () => {
    await db.exec(`delete from auth.users where id='${LOGIN}'`);
    expect(await as(OWNER,`select active,profile_id from employees where id='${STAFF}'`)).toEqual([{active:true,profile_id:null}]);
    expect(await as(OWNER,`select expected::int from expense_dues where employee_id='${STAFF}'`)).toEqual([{expected:2000000}]);
  });
});


describe("SaaS maxsus rollari", () => {
  let CUSTOM: string;
  const USER = id(91);
  const EMP = id(92);
  let foreignRole: string;

  it("har bir bog'cha uchun mustaqil boshlang'ich rollar yaratiladi", async () => {
    const roles = await as(OWNER, "select system_key from access_roles order by system_key");
    expect(roles.map((r) => r.system_key)).toEqual(["accountant", "admin", "director", "teacher", "teacher_payments"]);
    foreignRole = (await as<{ id: string }>(OWNER2, "select id from access_roles where system_key='admin'"))[0].id;
    expect(await as(OWNER, `select id from access_roles where id='${foreignRole}'`)).toEqual([]);
  });

  it("egasi yangi rol yaratadi va xodimga biriktiradi", async () => {
    CUSTOM = (await as<{ id: string }>(OWNER, `insert into access_roles(org_id,name,permissions) values ('${ORG}','Kuzatuvchi',array['groups.view']) returning id`))[0].id;
    await db.exec(`insert into auth.users values ('${USER}'); insert into employees(id,org_id,full_name,position) values ('${EMP}','${ORG}','Test kuzatuvchi','Sinov')`);
    await db.query(`select attach_staff_role_account('${ORG}','${EMP}','${USER}','observer-test','${CUSTOM}',array['${G1}']::uuid[])`);
    expect((await as(USER, "select my_access() as access"))[0].access).toMatchObject({ role_name: "Kuzatuvchi", group_scope: "assigned", permissions: ["groups.view"] });
    expect(await as(USER, "select id from groups")).toEqual([{ id: G1 }]);
    expect(await as(USER, "select id from children")).toEqual([]);
    expect(await as(USER, "select group_id from group_child_counts()")).toEqual([{ group_id: G1 }]);
    expect(await as(USER, "select id from expenses")).toEqual([]);
  });

  it("xodim rolni o'zgartira olmaydi va boshqa tenant roli biriktirilmaydi", async () => {
    await expect(as(USER, `insert into access_roles(org_id,name) values ('${ORG}','Admin2')`)).rejects.toThrow(/row-level security/);
    expect(await as(USER, `update access_roles set name='X' where id='${CUSTOM}' returning id`)).toEqual([]);
    const assign = (uid: string, rid: string) => as(uid, `select set_staff_role_access('${EMP}',true,'${rid}',array['${G1}']::uuid[])`);
    await expect(assign(USER, CUSTOM)).rejects.toThrow(/not allowed/);
    await expect(assign(OWNER, foreignRole)).rejects.toThrow(/role unavailable/);
    await expect(as(OWNER, `update access_roles set active=false where id='${CUSTOM}'`)).rejects.toThrow(/role in use/);
  });

  it("rol tahriri mavjud sessiyaga ta'sir qiladi, ko'rish va yozish mustaqil", async () => {
    await as(OWNER, `update access_roles set permissions=array['children.view'] where id='${CUSTOM}'`);
    expect((await as(USER, "select my_access() as access"))[0].access).toMatchObject({ permissions: ["children.view"] });
    expect(await as(USER, `select id from children where id='${KID1}'`)).toEqual([{ id: KID1 }]);
    expect(await as(USER, `select id from children where id='${KID2}'`)).toEqual([]);
    expect(await as(USER, `update children set monthly_fee=1 where id='${KID1}' returning id`)).toEqual([]);
    const pay = () => as<{ id: string }>(USER, `insert into payments(child_id,amount) values ('${KID1}',1) returning id`);
    await expect(pay()).rejects.toThrow(/row-level security/);
    await as(OWNER, `update access_roles set permissions=array['children.view','payments.receive'] where id='${CUSTOM}'`);
    const [payment] = await pay();
    expect(await as(USER, `delete from payments where id='${payment.id}' returning id`)).toEqual([]);
    await expect(as(OWNER, `delete from payments where id='${payment.id}'`)).rejects.toThrow(/reason_required/);
    await as(OWNER, `select cancel_payment('${KID1}','${payment.id}','Sinov')`);
    await expect(as(OWNER, `update access_roles set permissions=array['payments.receive'] where id='${CUSTOM}'`)).rejects.toThrow(/check constraint/);
  });

  it("xarajatlarni faqat ko'rish roli mutatsiyaga yo'l qo'ymaydi", async () => {
    await as(OWNER, `update access_roles set group_scope='all',permissions=array['expenses.view'] where id='${CUSTOM}'`);
    expect((await as(USER, "select id from expenses")).length).toBeGreaterThan(0);
    await expect(as(USER, `insert into expenses(org_id,amount,category) values ('${ORG}',1,'Test')`)).rejects.toThrow(/row-level security/);
    expect(await as(USER, "delete from expenses returning id")).toEqual([]);
    expect(await as(USER, "select id from employees")).toEqual([]);
    expect((await as(OWNER, "select my_access() as access"))[0].access).toMatchObject({ role_name: "Egasi", group_scope: "all" });
  });
});

describe("SaaS platform administration", () => {
  const PLATFORM = id(120), NEW_OWNER = id(121), ANOTHER = id(122);
  let plan: string, organization: string;

  it("mavjud bog'chalarning obunasi muddatsiz va faol saqlanadi", async () => {
    expect(await as(OWNER, "select saas_account_status() as state")).toEqual([{ state: "tenant" }]);
    expect(await admin(`select status,ends_on from saas_subscriptions where org_id='${ORG}'`)).toEqual([{ status: "active", ends_on: null }]);
    expect(await as(OWNER, "select id from saas_plans")).toEqual([]);
    expect(await as(OWNER, "select org_id from saas_subscriptions")).toEqual([]);
  });

  it("platform admin mustaqil hisob, egasi o'zini super admin qila olmaydi", async () => {
    await db.exec(`insert into auth.users(id,email) values ('${PLATFORM}','platform@users.boqcha.app'),('${NEW_OWNER}','newowner@users.boqcha.app'),('${ANOTHER}','another@users.boqcha.app');
      insert into saas_admins(id,full_name,login) values ('${PLATFORM}','Super Admin','platform')`);
    expect(await as(PLATFORM, "select saas_account_status() as state")).toEqual([{ state: "platform" }]);
    expect(await as(PLATFORM, "select id from children")).toEqual([]);
    expect(await as(OWNER, "select id from saas_admins")).toEqual([]);
    await expect(as(OWNER, `insert into saas_admins(id,full_name,login) values ('${OWNER}','Owner','owner')`)).rejects.toThrow(/permission denied/);
    await expect(as(OWNER, "insert into saas_plans(name,price,duration_days) values ('Unauthorized',100,30)")).rejects.toThrow(/row-level security/);
    await expect(as(OWNER, `select saas_suspend_subscription('${ORG}',true)`)).rejects.toThrow(/not allowed/);
    expect((await as(PLATFORM, "select id from organizations")).length).toBeGreaterThanOrEqual(2);
  });

  it("super admin tarif, bog'cha, egasi va obunani yaratadi", async () => {
    plan = (await as<{ id: string }>(PLATFORM, "insert into saas_plans(name,price,duration_days) values ('QA Pro',250000,30) returning id"))[0].id;
    organization = (await as<{ org: string }>(PLATFORM, `select saas_create_organization('QA bogcha','+998900000000','${NEW_OWNER}','Yangi egasi','newowner','${plan}','active',public.local_today()) as org`))[0].org;
    expect(await as(NEW_OWNER, "select saas_account_status() as state")).toEqual([{ state: "tenant" }]);
    expect(await as(NEW_OWNER, "select id from organizations")).toEqual([{ id: organization }]);
    expect(await as(NEW_OWNER, "select id from access_roles")).toHaveLength(5);
    expect(await as(OWNER, `select id from organizations where id='${organization}'`)).toEqual([]);
    expect(await as(PLATFORM, `select price::int,duration_days from saas_plans where id='${plan}'`)).toEqual([{ price: 250000, duration_days: 30 }]);
    await expect(as(PLATFORM, `select saas_add_owner('${organization}','${ANOTHER}','Another','another')`)).rejects.toThrow(/owner already exists/);
    await expect(as(OWNER, `select saas_add_owner('${organization}','${ANOTHER}','Another','another')`)).rejects.toThrow(/not allowed/);
  });

  it("muddat tugashi mavjud sessiyaga ta'sir qiladi va uzaytirish takrorlanmaydi", async () => {
    await as(PLATFORM, `select saas_set_subscription('${organization}','${plan}','active',public.local_today()-30,public.local_today()-1)`);
    expect(await as(NEW_OWNER, "select saas_account_status() as state")).toEqual([{ state: "expired" }]);
    expect(await as(NEW_OWNER, "select id from organizations")).toEqual([]);
    expect(await as(NEW_OWNER, "select my_access() as access")).toEqual([{ access: null }]);
    await expect(as(NEW_OWNER, `insert into groups(org_id,name) values ('${organization}','Blocked')`)).rejects.toThrow(/row-level security/);
    const request = id(125);
    await as(PLATFORM, `select saas_renew_subscription('${organization}','${request}')`);
    expect(await as(NEW_OWNER, "select saas_account_status() as state")).toEqual([{ state: "tenant" }]);
    const renewal = await as(PLATFORM, `select (ends_on-public.local_today())::int as remaining from saas_subscriptions where org_id='${organization}'`);
    expect(renewal).toEqual([{ remaining: 29 }]);
    await as(PLATFORM, `select saas_renew_subscription('${organization}','${request}')`);
    expect(await as(PLATFORM, `select (ends_on-public.local_today())::int as remaining from saas_subscriptions where org_id='${organization}'`)).toEqual(renewal);
  });

  it("to'xtatilgan tenant egasi va xodimining RLS huquqi yopiladi, qayta kirish tiklanadi", async () => {
    await as(PLATFORM, `select saas_suspend_subscription('${ORG}',true)`);
    expect(await as(OWNER, "select saas_account_status() as state")).toEqual([{ state: "suspended" }]);
    expect(await as(id(91), "select saas_account_status() as state")).toEqual([{ state: "suspended" }]);
    expect(await as(OWNER, "select id from children")).toEqual([]);
    expect(await as(id(91), "select id from expenses")).toEqual([]);
    expect(await as(OWNER, "select id from expenses")).toEqual([]);
    await expect(as(OWNER, "select ensure_expense_dues()")).rejects.toThrow(/not allowed/);
    await as(PLATFORM, `select saas_suspend_subscription('${ORG}',false)`);
    expect(await as(OWNER, "select saas_account_status() as state")).toEqual([{ state: "tenant" }]);
    expect((await as(OWNER, "select id from children")).length).toBeGreaterThan(0);
    expect((await as(PLATFORM, `select id from saas_subscription_events where org_id='${ORG}'`)).length).toBe(2);
  });

  it("tarif narxi yangilansa mavjud obuna narxi saqlanadi, arxivdagi tarif uzaytirilmaydi", async () => {
    await as(PLATFORM, `update saas_plans set price=300000,active=false where id='${plan}'`);
    expect(await as(PLATFORM, `select price::int from saas_subscriptions where org_id='${organization}'`)).toEqual([{ price: 250000 }]);
    await expect(as(PLATFORM, `select saas_renew_subscription('${organization}','${id(126)}')`)).rejects.toThrow(/plan unavailable/);
    expect(await as(NEW_OWNER, "select saas_account_status() as state")).toEqual([{ state: "tenant" }]);
  });
});

describe("SaaS plan limits and features", () => {
  const platform = id(120), owner = id(140), employeeUser = id(141);
  let plan: string, org: string, group: string, kid: string, employee: string;

  it("new plan accepts independent quotas and keeps legacy tenants unlimited", async () => {
    await db.exec(`insert into auth.users(id,email) values ('${owner}','quota-owner@users.boqcha.app'),('${employeeUser}','quota-worker@users.boqcha.app')`);
    plan = (await as<{ id: string }>(platform, "insert into saas_plans(name,price,duration_days,max_children,max_employees,max_groups) values ('QA Limited',100000,30,1,1,1) returning id"))[0].id;
    org = (await as<{ org: string }>(platform, `select saas_create_organization('QA limits','','${owner}','Quota owner','quota-owner','${plan}','active',public.local_today()) as org`))[0].org;
    expect((await as(owner, "select my_plan_usage() as usage"))[0].usage).toMatchObject({ children: { used: 0, limit: 1 }, employees: { used: 0, limit: 1 }, groups: { used: 0, limit: 1 } });
    expect((await as(OWNER, "select my_plan_usage() as usage"))[0].usage).toMatchObject({ children: { limit: null }, employees: { limit: null }, groups: { limit: null } });
    await expect(as(owner, `update saas_plans set max_children=-1 where id='${plan}'`)).resolves.toEqual([]);
    await expect(as(platform, `update saas_plans set max_children=-1 where id='${plan}'`)).rejects.toThrow(/check constraint/);
  });

  it("capacity is enforced on groups, active children and active employees", async () => {
    group = id(142);
    kid = id(143);
    employee = id(144);
    await as(owner, `insert into groups(id,org_id,name) values ('${group}','${org}','Quota group')`);
    await expect(as(owner, `insert into groups(org_id,name) values ('${org}','Too many')`)).rejects.toThrow(/plan_limit_groups/);
    await as(owner, `insert into children(id,org_id,group_id,first_name,last_name) values ('${kid}','${org}','${group}','One','Child')`);
    await expect(as(owner, `insert into children(org_id,group_id,first_name,last_name) values ('${org}','${group}','Two','Child')`)).rejects.toThrow(/plan_limit_children/);
    await as(owner, `insert into employees(org_id,full_name,position) values ('${org}','QA employee','Tarbiyachi')`);
    employee = (await as<{ id: string }>(owner, "select id from employees"))[0].id;
    await expect(as(owner, `insert into employees(org_id,full_name,position) values ('${org}','Second','Oshpaz')`)).rejects.toThrow(/plan_limit_employees/);
    expect((await as(platform, `select saas_org_usage('${org}') as usage`))[0].usage).toMatchObject({ children: { used: 1, limit: 1 }, employees: { used: 1, limit: 1 }, groups: { used: 1, limit: 1 } });
    expect(await as(OWNER2, "select my_plan_usage() as usage")).toMatchObject([{ usage: { name: "Muddatsiz" } }]);
    expect(await as(owner, `select saas_org_usage('${ORG}') as usage`)).toEqual([{ usage: null }]);
  });

  it("archiving frees capacity and reactivating counts toward the limit", async () => {
    await as(owner, `update children set status='left' where id='${kid}'`);
    await as(owner, `insert into children(org_id,group_id,first_name,last_name) values ('${org}','${group}','New','Child')`);
    await expect(as(owner, `update children set status='active' where id='${kid}'`)).rejects.toThrow(/plan_limit_children/);
    await as(owner, `update employees set active=false where id='${employee}'`);
    await as(owner, `insert into employees(org_id,full_name,position) values ('${org}','New employee','Oshpaz')`);
    await expect(as(owner, `update employees set active=true where id='${employee}'`)).rejects.toThrow(/plan_limit_employees/);
    await as(platform, `update saas_plans set max_children=0,max_employees=0,max_groups=0 where id='${plan}'`);
    expect(await as(owner, `select id from children where org_id='${org}'`)).toHaveLength(2);
    await as(owner, `update children set first_name='Edited' where org_id='${org}' and status='active'`);
    await expect(as(owner, `insert into groups(org_id,name) values ('${org}','Blocked')`)).rejects.toThrow(/plan_limit_groups/);
  });

  it("plan permission changes affect owners and current staff sessions", async () => {
    await as(platform, `update saas_plans set max_employees=null where id='${plan}'`);
    const role = (await as<{ id: string }>(owner, "select id from access_roles where system_key='admin'"))[0].id;
    const activeEmployee = (await as<{ id: string }>(owner, "select id from employees where active=true"))[0].id;
    await db.query(`select attach_staff_role_account('${org}','${activeEmployee}','${employeeUser}','quota-worker','${role}',array['${group}']::uuid[])`);
    await as(platform, `update saas_plans set features=array['children.view','attendance.view','attendance.manage','staff.view','staff.accounts'] where id='${plan}'`);
    expect((await as(owner, "select my_access() as access"))[0].access).toMatchObject({ permissions: ["attendance.view","children.view","staff.view","attendance.manage"] });
    const workerAccess = (await as(employeeUser, "select my_access() as access"))[0].access as { permissions: string[] };
    expect(workerAccess.permissions).not.toContain("expenses.view");
    await expect(as(owner, `insert into expenses(org_id,amount,category) values ('${org}',10,'QA')`)).rejects.toThrow(/row-level security/);
    expect(await as(owner, `delete from children where id='${kid}' returning id`)).toEqual([]);
    await expect(as(owner, `insert into access_roles(org_id,name) values ('${org}','Forbidden')`)).rejects.toThrow(/row-level security/);
    const activeKid = (await as<{ id: string }>(owner, "select id from children where status='active'"))[0].id;
    await expect(as(owner, `insert into attendance(child_id,method) values ('${activeKid}','face')`)).rejects.toThrow(/row-level security/);
    await as(owner, `insert into attendance(child_id,method) values ('${activeKid}','manual')`);
    await expect(as(platform, `update saas_plans set features=array['attendance.face'] where id='${plan}'`)).rejects.toThrow(/check constraint/);
    await as(platform, `update saas_plans set features=array['children.view'] where id='${plan}'`);
    expect(await as(employeeUser, "select saas_account_status() as state")).toEqual([{ state: "denied" }]);
    expect(await as(employeeUser, "select id from children")).toEqual([]);
    expect(await as(owner, "select saas_account_status() as state")).toEqual([{ state: "tenant" }]);
  });

  it("switching to unlimited plan capacity allows adding records without deleting history", async () => {
    await as(platform, `update saas_plans set max_children=null,max_groups=null,max_employees=null,features=private.all_plan_features() where id='${plan}'`);
    await as(owner, `insert into groups(org_id,name) values ('${org}','New group')`);
    expect((await as(owner, "select my_plan_usage() as usage"))[0].usage).toMatchObject({ groups: { used: 2, limit: null }, children: { used: 1, limit: null } });
    expect(await as(employeeUser, "select saas_account_status() as state")).toEqual([{ state: "tenant" }]);
  });
});

it("seeds catalog only once and completes only matching requests", async () => {
  const seed = readFileSync("supabase/plan-catalog.sql", "utf8");
  await db.exec(seed);
  await db.exec(seed);
  const plans = await admin("select id,name,price::int,features from saas_plans where name ~ '^(Start|Pro|Premium|Sinov)'");
  expect(plans).toHaveLength(10);
  expect(plans.find(p => p.name === "Start")?.features).not.toContain("attendance.face");
  expect(plans.find(p => p.name === "Pro · 6 oy")?.price).toBe(1074600);
  const plan = plans.find(p => p.name === "Pro")!.id;
  const insert = `insert into saas_upgrade_requests(org_id,plan_id,price,duration_days) values ('${ORG}','${plan}',199000,30)`;
  await expect(as(OWNER, insert)).rejects.toThrow(/permission denied/);
  await admin(insert);
  await expect(admin(insert)).rejects.toThrow(/duplicate key/);
  expect(await as(OWNER2,"select * from saas_upgrade_requests")).toEqual([]);
  expect(await as(id(120),"select * from saas_upgrade_requests")).toHaveLength(1);
  await as(id(120), `select saas_set_subscription('${ORG}','${plan}','active',public.local_today(),public.local_today()+29)`);
  expect(await admin("select * from saas_upgrade_requests")).toEqual([]);
});

describe("Payment approvals", () => {
  const reviewer=id(120);
  async function payment(n:number) {
    await admin(`insert into saas_payments(id,org_id,plan_id,org_name,owner_name,phone,plan_name,price,days,receipt,fingerprint,sub_version)
      select '${id(n)}',org_id,plan_id,'QA','Test','phone','Pro',199000,30,'test','${n}',updated_at from saas_subscriptions where org_id='${ORG}'`);
  }
  const decide = (n:number,approve=true) => `select decide_payment('${id(n)}','${reviewer}',${approve},'telegram') as result`;
  it("blocks tenant reads and direct calls, renews once", async()=>{
    await payment(201);
    await expect(as(OWNER, "select * from billing_config")).rejects.toThrow(/permission denied/);
    await expect(as(OWNER, "select * from saas_payments")).rejects.toThrow(/permission denied/);
    await expect(as(OWNER, decide(201))).rejects.toThrow(/permission denied/);
    await expect(payment(202)).rejects.toThrow(/duplicate key/);
    await expect(admin(decide(201).replace(reviewer,OWNER))).rejects.toThrow(/unauthorized/);
    expect(await admin(decide(201))).toEqual([{result:"approved"}]);
    expect(await admin(decide(201,false))).toEqual([{result:"approved"}]);
    expect(await admin(`select ends_on-local_today() as days from saas_subscriptions where org_id='${ORG}'`)).toEqual([{days:59}]);
  });
  it("rejects stale orders, rejection never changes access",async()=>{
    await payment(202);
    await admin(`update saas_subscriptions set updated_at=now()+interval '1 second' where org_id='${ORG}'`);
    expect(await admin(decide(202))).toEqual([{result:"conflict"}]);
    expect(await admin(decide(202,false))).toEqual([{result:"rejected"}]);
    expect(await admin(decide(202))).toEqual([{result:"rejected"}]);
  });
});

it("bot helpers start disabled, cannot be read by tenants and reset on unlink",async()=>{
  await admin(`update billing_config set admin_id='${id(120)}',chat_id='1'`);
  await admin(`insert into bot_helpers(owner_id,label,invite,expires_at) values ('${id(120)}','QA','code',now()+interval '15 minutes')`);
  await expect(as(OWNER,"select * from bot_helpers")).rejects.toThrow(/permission denied/);
  await expect(admin("update bot_helpers set enabled=true")).rejects.toThrow(/check constraint/);
  await admin("update bot_helpers set chat_id='2',invite=null");
  expect(await admin("select enabled from bot_helpers")).toEqual([{enabled:false}]);
  await admin("update bot_helpers set enabled=true");
  await admin("update billing_config set chat_id=null,admin_id=null");
  expect(await admin("select * from bot_helpers")).toEqual([]);
});

it("restricts recovery codes, consumes once and revokes on password change", async()=>{
  const issue = `insert into account_recovery values ('${OWNER}',repeat('a',64),now()+interval '15 minutes')`;
  await admin(issue);
  await expect(as(OWNER,"select * from account_recovery")).rejects.toThrow(/permission denied/);
  const consume = "delete from account_recovery where digest=repeat('a',64) and expires_at>now() returning user_id";
  expect(await admin(consume)).toEqual([{user_id:OWNER}]);
  expect(await admin(consume)).toEqual([]);
  await admin(issue);
  await admin(`update auth.users set encrypted_password='changed' where id='${OWNER}'`);
  expect(await admin(consume)).toEqual([]);
});

it("preserves original child records without backfilling dates or generating fees",async()=>{
  const rows=await admin(`select admitted_on,first_bill from children where id='${KID1}'`);
  expect(rows).toEqual([{admitted_on:null,first_bill:null}]);
  expect(await admin(`select group_name from child_moves where child_id='${KID1}' order by id limit 1`)).toEqual([{group_name:"G1"}]);
});

describe("Child finance • isolated tenant",()=>{
  const org=id(820), owner=id(821), group=id(822), kid=id(823), other=id(824);
  const day="public.local_today()";
  const period="public.current_period()";
  const row=(key:string,g=group)=>`jsonb_build_object('id','${key}','group_id','${g}','org_id','${org}','first_name','Ali','last_name','Vali','phone','998','monthly_fee',500,'discount',50,'opening_credit',100,'admitted_on',${day},'first_bill',${period})`;
  beforeAll(async()=>{
    await db.exec(`insert into auth.users(id) values ('${owner}');
    insert into organizations(id,name) values ('${org}','Finance QA');
    insert into profiles(id,org_id,role,full_name,login) values('${owner}','${org}','owner','Finance','finance-new');
    insert into groups(id,org_id,name) values('${group}','${org}','A'),('${other}','${org}','B')`);
  });
  it("rolls back a batch with another tenant's group and enforces opening balances",async()=>{
    await expect(as(owner,`select save_children(jsonb_build_array(${row(kid)},${row(id(825),G1)}),false)`)).rejects.toThrow();
    expect(await as(owner,"select id from children")).toEqual([]);
    await as(owner,`select save_children(jsonb_build_array(${row(kid)}),false)`);
    expect(await as(owner,"select current_due from child_balances")).toEqual([{current_due:350}]);
    expect(await as(OWNER,`select * from child_moves where child_id='${kid}'`)).toEqual([]);
    await as(owner,`update children set group_id='${other}' where id='${kid}'`);
    expect(await as(owner,"select group_name from child_moves order by id")).toEqual([{group_name:"A"},{group_name:"B"}]);
  });
  it("future billing has no early charge and a full month on leave is waived",async()=>{
    const next=id(826);
    await as(owner,`select save_children(jsonb_build_array(${row(next)} || jsonb_build_object('opening_credit',0,'admitted_on',(${period}+interval '1 month 3 days')::date,'first_bill',(${period}+interval '1 month')::date)),false)`);
    expect(await as(owner,`select * from charges where child_id='${next}'`)).toEqual([]);
    await expect(as(owner,`insert into attendance(child_id,method) values('${next}','manual')`)).rejects.toThrow(/not_attending/);
    await as(owner,`update children set leave_start=${period},leave_end=(${period}+interval '1 month - 1 day')::date where id='${kid}'`);
    expect(await as(owner,`select amount from charges where child_id='${kid}'`)).toEqual([{amount:0}]);
    await as(owner,`update children set leave_start=null,leave_end=null where id='${kid}'`);
  });
  const post=(key:string,total=200)=>`select receive_payment('${kid}','${key}',${total},${day},'cash','fee')`;
  it("deduplicates retries, keeps separate equal receipts, journals reversal and prevents replay",async()=>{
    await as(owner,post(id(827)));
    await as(owner,post(id(827)));
    await expect(as(owner,post(id(827),201))).rejects.toThrow(/request_changed/);
    await as(owner,post(id(828)));
    expect(await as(owner,"select amount from payments")).toHaveLength(2);
    expect(await as(owner,`select advance from child_balances where child_id='${kid}'`)).toEqual([{advance:50}]);
    await expect(as(OWNER2,post(id(829)))).rejects.toThrow();
    await as(owner,`select cancel_payment('${kid}','${id(828)}','Kassa xatosi')`);
    await expect(as(owner,post(id(828)))).rejects.toThrow(/cancelled_payment/);
    expect(await as(owner,"select reason from cancelled_payments")).toEqual([{reason:"Kassa xatosi"}]);
    expect(await as(OWNER,`select * from cancelled_payments where child_id='${kid}'`)).toEqual([]);
  });
  it("rejects stale close totals, locks cash and expenses only in that tenant",async()=>{
    await expect(as(owner,`select close_finance('day',${day},0,0,0)`)).rejects.toThrow(/totals_changed/);
    await as(owner,`select close_finance('day',${day},200,0,200)`);
    await expect(as(owner,post(id(829)))).rejects.toThrow(/finance_closed/);
    await expect(as(owner,`select cancel_payment('${kid}','${id(827)}','Sinov')`)).rejects.toThrow(/finance_closed/);
    await expect(as(owner,`insert into expenses(org_id,category,amount) values('${org}','Sinov',10)`)).rejects.toThrow(/finance_closed/);
    expect(await as(OWNER,"select * from finance_closes")).toEqual([]);
    expect(await as(owner,`select current_due from balances_at(${period}) where child_id='${kid}'`)).toEqual([{current_due:150}]);
  });
  it("computes past balances without later payments and protects closed months",async()=>{
    const last="(public.current_period()-interval '1 month')::date";
    await admin(`update children set opening_period=${last} where id='${kid}'`);
    await admin(`insert into charges(child_id,period,amount) values('${kid}',${last},600)`);
    await as(owner,`select receive_payment('${kid}','${id(833)}',100,${last},'card','test')`);
    expect(await as(owner,`select current_due from balances_at(${last}) where child_id='${kid}'`)).toEqual([{current_due:400}]);
    await as(owner,`select close_finance('month',${last},100,0,0)`);
    await expect(as(owner,`select receive_payment('${kid}','${id(835)}',100,${last},'card','test')`)).rejects.toThrow(/finance_closed/);
    await expect(as(owner,`select set_opening_debt('${kid}',1)`)).rejects.toThrow(/finance_closed/);
  });
});

it("simulates 4 January intake, January close and February receipts on a local database",async()=>{
  const org=id(860),user=id(861),group=id(862),kid=id(863);
  const setClock=(iso:string)=>db.exec(`set local test.local_day = '${iso}'`);
  await db.exec("begin");
  try {
    await db.exec("create or replace function public.local_today() returns date language sql stable as 'select current_setting(''test.local_day'')::date'");
    await setClock("2026-12-25");
    await db.exec(`insert into auth.users(id) values ('${user}');
      insert into organizations(id,name) values('${org}','January QA');
      insert into profiles(id,org_id,role,full_name,login) values('${user}','${org}','owner','Test','janqa');
      insert into groups(id,org_id,name) values('${group}','${org}','January')`);
    const data={org_id:org,group_id:group,id:kid,first_name:"Ali",last_name:"Vali",phone:"998",monthly_fee:600000,discount:100000,admitted_on:"2027-01-04",first_bill:"2027-01-01"};
    await as(user,`select save_children('${JSON.stringify([data])}',false)`);
    expect(await as(user,"select * from charges")).toEqual([]);
    await setClock("2027-01-04");
    await as(user,"select ensure_charges()");
    expect(await as(user,"select current_due from child_balances")).toEqual([{current_due:500000}]);
    await as(user,`select receive_payment('${kid}','${id(864)}',300000,'2027-01-04','transfer','')`);
    await setClock("2027-02-01");
    await as(user,"select close_finance('month','2027-01-01',300000,0,0)");
    await as(user,`select receive_payment('${kid}','${id(865)}',250000,'2027-02-01','cash','')`);
    expect(await as(user,"select current_due from balances_at('2027-01-01')")).toEqual([{current_due:200000}]);
    expect(await as(user,"select current_due,debt from child_balances")).toEqual([{current_due:450000,debt:0}]);
    const next={...data,id:id(867),first_bill:"2027-02-01",admitted_on:"2027-02-01",opening_debt:150000};
    await as(user,`select save_children('${JSON.stringify([next])}',false)`);
    expect(await as(user,`select debt from child_balances where child_id='${next.id}'`)).toEqual([{debt:150000}]);
    expect(await as(user,`select opening_period::text, public.current_period()::text as current_month from children where id='${next.id}'`)).toEqual([{opening_period:"2027-02-01",current_month:"2027-02-01"}]);
    expect(await as(user,`select debt from balances_at('2027-01-01') where child_id='${next.id}'`)).toEqual([{debt:0}]);
  } finally { await db.exec("rollback"); }
});

it("books one payment, preserves days and isolates future subscription changes", async () => {
  const [a,o,p,r,q,user] = [881,882,883,884,885,886].map(id);
  await db.exec(`insert into auth.users(id,email) values ('${a}','op@platform.boqcha.app'),('${user}','ops@users.boqcha.app');
    insert into saas_admins(id,full_name,login) values ('${a}','Ops','op');
    insert into organizations(id,name) values ('${o}','Ops');
    insert into profiles(id,org_id,role,login,full_name) values ('${user}','${o}','owner','ops','Ops');
    insert into saas_plans(id,name,price,duration_days) values ('${p}','Ops package',90000,30)`);
  const book=(key:string,day="local_today()",kind="cash",ref="doc1")=>`select book_subscription('${key}','${o}','${p}',90000,30,'${kind}',${day},'${ref}','',(select updated_at from saas_subscriptions where org_id='${o}'))`;
  const interval=`select ends_on-local_today() as days,suspended from saas_subscriptions where org_id='${o}'`;
  await expect(as(user,book(r))).rejects.toThrow(/not allowed/);
  await as(a,book(r));
  await as(a,book(r));
  expect(await as(a,interval)).toEqual([{days:29,suspended:false}]);
  await expect(as(a,book(id(889)))).rejects.toThrow(/duplicate/);
  await as(a,book(id(889),"local_today()","transfer","doc2"));
  expect(await as(a,interval)).toEqual([{days:59,suspended:false}]);
  expect(await as(a,"select (platform_totals()->>'manual')::int as total")).toEqual([{total:180000}]);
  await expect(as(a,book(q,"local_today()+1","schedule"))).rejects.toThrow(/overlap/);
  await as(a,book(q,"local_today()+60","schedule"));
  await as(a,`select cancel_schedule('${q}')`);
  await as(a,book(id(887),"local_today()+60","schedule"));
  await expect(as(a,`update saas_plans set active=false where id='${p}'`)).rejects.toThrow(/scheduled/);
  expect(await as(user,"select * from saas_schedule")).toEqual([]);
  await as(a,"select apply_due_schedules()");
  expect(await as(a,interval)).toEqual([{days:59,suspended:false}]);
  await as(a,`select saas_suspend_subscription('${o}',true)`);
  await db.exec(`update saas_schedule set starts_on=local_today(),ends_on=local_today()+29 where id='${id(887)}'`);
  await as(OWNER,"select apply_due_schedules()");
  expect(await as(a,interval)).toEqual([{days:59,suspended:true}]);
  await as(user,"select apply_due_schedules()");
  await as(a,"select apply_due_schedules()");
  expect(await as(a,interval)).toEqual([{days:29,suspended:true}]);
});
