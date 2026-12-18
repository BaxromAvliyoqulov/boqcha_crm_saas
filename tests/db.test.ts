import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

// Supabase'ning auth/storage sxemalarining minimal nusxasi.
const STUB = `
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key);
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
    await db.exec(`update profiles set can_take_payments = true where id='${TEACHER}'`);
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
