# Bog'cha CRM

Bog'cha uchun davomat (yuz orqali yoki qo'lda), badal, qarz, xarajat va hisobotlar.

**Rollar:** egasi (hammasi) va tarbiyachi (faqat o'z guruhlari).
**Texnologiya:** Next.js 16, Supabase (Postgres, Auth, Storage), face-api (brauzerda).

## Ishga tushirish (bir marta)

### 1. Supabase loyihasi
1. https://supabase.com da yangi loyiha oching (region: Frankfurt yaqinroq).
2. **SQL Editor** ga `supabase/migrations/20261217000000_init.sql` faylining hammasini qo'yib, **Run** qiling.
3. **Authentication > Sign In / Providers** da **Allow new users to sign up** ni **o'chiring**.
4. **Connect** / **API Keys** oynasidan URL, publishable key va secret key ni oling.

### 2. Sozlash
`.env.example` dan nusxa olib `.env.local` yarating va uchta qiymatni yozing.

```bash
npm install
npm run create-owner   # bog'cha nomi, egasining logini va paroli so'raladi
npm run dev            # http://localhost:3000
```

### 3. Vercel'ga chiqarish
1. Kodni GitHub'ga yuboring va Vercel'da reponi import qiling.
2. **Environment Variables** ga `.env.local` dagi uchta qiymatni kiriting.
   `SUPABASE_SECRET_KEY` ga hech qachon `NEXT_PUBLIC_` qo'shmang.
3. Deploy. Kamera faqat `https` (yoki `localhost`) da ishlaydi.

Vercel'ning bepul (Hobby) tarifi tijorat ishi uchun emas; mijozga topshirilsa Pro kerak.
Supabase bepul tarifi uzoq ishlatilmasa to'xtab qoladi va zaxira nusxa cheklangan.

## Ishlatish tartibi
1. Egasi: **Guruhlar** → guruh qo'shish.
2. **Tarbiyachilar** → hisob yaratish, keyin **Guruhlar** da guruhga biriktirish.
3. **Bolalar → Yangi bola**: ism, familiya, telefon, guruh, badal, rozilik, 3 ta surat.
4. **Davomat** → "Yuz orqali davomat". Tanimasa, "Keldi" tugmasi.
5. Pul olinganda bola sahifasida **To'lov qabul qilish**.

## Badal va qarz qoidasi
- Har oy bolaning badali hisobga yoziladi (davomatdan qat'i nazar).
- **Qarz** = o'tgan oylar badali − barcha to'lovlar. Joriy oy hali qarz emas.
- To'lov avval eski qarzni yopadi, ortig'i keyingi oylarga o'tadi.
- Badal o'zgarsa, keyingi oydan qo'llanadi (0 bo'lsa, shu oyga ham).
- Bola chiqarilsa badal to'xtaydi, yuz ma'lumoti o'chiriladi; qaytsa, qaytgan oyidan boshlanadi.
- Boshlanish oyi — bola tizimga qo'shilgan oy. Oldingi eski qarzlarni kiritish hozircha yo'q.

## Sinov (bog'chada albatta)
- [ ] Haqiqiy telefonda va yorug'likda 5-10 bola bilan yuz tanishni tekshirish
- [ ] O'xshash bolalar (egizaklar) noto'g'ri tanilmasligini tekshirish
- [ ] Tarbiyachi boshqa guruhni ko'rmasligini tekshirish
- [ ] To'lov va qarzni qog'ozdagi hisob bilan solishtirish
- [ ] Rozilik shaklini ota-onalarga imzolatish (`docs/rozilik.md`)

Noto'g'ri tanish chegarasi: `src/lib/face/match.ts` (`MAX_DISTANCE`, kichik = qat'iyroq).

## Cheklovlar
- Internet kerak (offline rejim yo'q).
- Jonlilik tekshiruvi yo'q: bolaning rasmini ko'rsatib belgilash mumkin. Davomat tarbiyachi nazoratida olinsin.
- Rasmni almashtirganda eski fayl Storage'da qoladi; bola o'chirilishi ilovada yo'q (faqat chiqariladi).
- SMS, Click/Payme, ota-ona kabineti keyingi bosqichga qoldirilgan.

## Tekshiruvlar
```bash
npm test        # hisob-kitob, ruxsatlar (RLS) va yordamchi funksiyalar
npm run lint
npm run build
```
