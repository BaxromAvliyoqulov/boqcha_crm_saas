# Bog'cha CRM

Bog'cha uchun davomat (yuz orqali yoki qo'lda), badal, qarz, xarajat va hisobotlar.

**Rollar:** Egasi, Admin, Mudira, Hisobchi, Tarbiyachi va bog'cha egasi yaratadigan maxsus rollar.
**Texnologiya:** Next.js 16, Supabase (Postgres, Auth, Storage), face-api (brauzerda).

## Ishga tushirish (bir marta)

### 1. Supabase loyihasi
1. https://supabase.com da yangi loyiha oching (region: Frankfurt yaqinroq).
2. **SQL Editor** da `supabase/migrations/` dagi SQL fayllarni nomi bo'yicha ketma-ket ishga tushiring.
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
2. **Xodimlar** → xodim qo'shish, lavozim va maosh belgilash, zarur bo'lsa **Rol berish** orqali login va guruhlarni biriktirish.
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

## Xarajat, maosh va doimiy to'lovlar

- Har bir bog'cha o'z xarajat toifalarini qo'shadi, nomini o'zgartiradi yoki arxivlaydi. Boshlang'ich toifalar yangi tashkilotga avtomatik yaratiladi.
- Xodimlar bo'limida login talab qilmaydigan xodimlar va tarbiyachilarning oyligi belgilanadi. Kirish hisobi o'chirilganda xodimning yozuvi va maosh tarixi saqlanadi. Xodim arxivlanganda kirish huquqi bloklanadi.
- Oylik maosh va doimiy to'lovlar boshlanish oyidan hisoblanadi. Reja o'zgarganda avval hisoblangan oylar saqlanadi. Joriy oy summasini alohida tahrirlash mumkin.
- Qisman to'lov, avans yoki bir nechta majburiyatni yopish haqiqiy to'lov sanasida xarajatlarga yoziladi. To'lov xato bo'lsa, xarajatlar tarixidan bekor qiling.
- Mavjud Supabase bazasiga yangi kodni chiqarishdan avval `20261220000000_expense_management.sql` migratsiyasini bir marta qo'llang. Eski xarajatlar va tarbiyachilar saqlanadi; yangi jadvallar tenant RLS siyosati bilan himoyalangan.

## Xodimlar va tizimga kirish huquqlari

- Lavozimlar har bir bog'cha uchun alohida katalogda saqlanadi. Boshlang'ich lavozimlar avtomatik yaratiladi; qo'shish, nomini o'zgartirish va arxivlash mumkin.
- Har bir xodim bir marta yaratiladi. Kirish uchun tizim roli tanlanadi, login va guruhlar biriktiriladi. Lavozim ruxsatlarni avtomatik oshirmaydi.
- Kirish huquqini o'chirish maoshni to'xtatmaydi. Xodimni arxivlash kelgusi maoshlarni to'xtatadi va mavjud sessiyaning RLS ruxsatlarini ham bekor qiladi. Qayta faollashtirilganda login roli alohida beriladi.
- Mavjud bazada `20261221000000_staff_management.sql` migratsiyasini qo'llang. U eski xodim va tarbiyachi hisoblarini bog'laydi, lavozimlar tarixini saqlaydi.

## Rollar va ruxsatlar

- Egasi **Rollar va ruxsatlar** sahifasida har bir rol uchun sahifalarni ko'rish, alohida amallarni bajarish va guruhlar doirasini belgilaydi.
- Admin, Mudira, Hisobchi, Tarbiyachi boshlang'ich rollari har bir bog'chaga mustaqil yaratiladi. Xodimga **Xodimlar** sahifasidan rol biriktiriladi.
- Rol o'zgarishlari mavjud sessiyadagi server va RLS ruxsatlariga darhol ta'sir qiladi. Egasi boshqaruvi himoyalangan.
- Mavjud bazada yangi koddan avval `20261222000000_access_roles.sql` migratsiyasini qo'llang.

## SaaS super admin

- Yangi loyiha yoki mavjud production bazasiga `20261223000000_saas_admin.sql` migratsiyasini oldingi migratsiyalardan keyin qo'llang. Mavjud bog'chalar muddatsiz faol obuna bilan saqlanadi.
- Platforma administratorini alohida Auth hisobida `npm run create-super-admin` orqali yarating. Login va parolni terminalda kiriting. Mavjud bog'cha egasi platforma adminiga aylantirilmaydi.
- Platforma hisobi bilan /super-admin-login orqali tizimga kiring. Bog'cha loginlaridan alohida hisob ishlatiladi. `/super-admin` sahifasida yangi tarif, bog'cha, egasi va obuna yaratiladi. Obuna muddati, narxi, uzaytirish, to'xtatish va egasi parolini yangilash shu yerda boshqariladi.
- Tarif narxi va obuna muddati boshqaruv panelida belgilanadi. Obuna tugash kuni ham faol; keyingi kundan kirish bloklanadi. Oldindan hisoblangan davrlar saqlanadi. Tarif arxivlanganda avvalgi obunalar amal qiladi; yangi obunaga yoki uzaytirishga arxiv tarif tanlanmaydi.
- Tariflar va subscription yozuvlari platforma administratoriga tegishli. Bog'cha egasi va xodimlari obuna holatidan kelib chiqib RLS darajasida cheklanadi. Administrator obuna davrini kelishilgan to'lov asosida qo'lda uzaytiradi.

## Tarif limitlari va funksiyalar

- `20261224000000_plan_entitlements.sql` migratsiyasi tariflarga faol bolalar, faol xodimlar va jami guruhlar limitlarini qo'shadi. Bo'sh limit cheklanmagan. 0 yangi faol yozuv yaratishni bloklaydi.
- Super admin tarif formasi orqali 24 ta funksiya va bo'lim ruxsatini boshqaradi. Xodimga samarali ruxsat — uning roli va tarif funksiyalarining kesishmasi. Xodim loginlari o'chirilsa, egasi kirishi saqlanadi.
- Mavjud tariflar boshlanishda cheklanmagan va barcha funksiyalari mavjud. Tarifdagi o'zgarishlar unga ulangan obunalarga darhol ta'sir qiladi, obunaning saqlangan narxi va avvalgi ma'lumotlar saqlanadi.
- Tarif pasaytirilganda ortiqcha yozuvlar o'chirilmaydi. Qo'shish va arxivdan qayta faollashtirish limit bo'yicha RLS hamda triggerlar bilan tekshiriladi. Egasi **Mening tarifim** sahifasidan foydalanish holatini ko'radi.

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

## Tariflar va yangilash so‘rovlari

Migratsiyalardan so‘ng `supabase/plan-catalog.sql` ni SQL muharririda bir marta ishlating. Start, Pro va Premium uchun 30, 180 va 365 kunlik muddatlar alohida tariflar. Narx yoki ruxsat tahriri boshqa muddatlarga ko‘chmaydi. Katalog mavjud pullik tariflarni qayta yozmaydi. Sinovga bog‘cha ulanmagan bo‘lsa limitlar 100/20/10 bo‘ladi.

Egasi “Mening tarifim”dan yoki limitning kamida 80 foizi band bo‘lganda so‘rov yuboradi. Har bir bog‘chaga bitta ochiq so‘rov saqlanadi. So‘rov avtomatik to‘lov yoki ruxsat bermaydi. Super admin bog‘chani ochib, narx, to‘lov va sanalarni tekshiradi. Mos faol obuna saqlanganda so‘rov yopiladi. Oldingi ilova versiyasiga qaytilsa tarif va so‘rov yozuvlarini saqlang.

## Obuna to‘lovlari

20261226000000_billing.sql migratsiyasini ilovadan oldin qo‘llang. Super admin → To‘lovlar → To‘lov va aloqa orqali ochiq kontakt va rasmiy QR yoki HTTPS to‘lov manzilini sozlang. Rekvizit kiritilmaguncha oddiy so‘rov oqimi qoladi. Oldingi so‘rovlarni avval yoping.

Alohida botni productiondagi “Botni ulash” orqali ulang. Ko‘rsatilgan buyruqni botga o‘z shaxsiy chatingizda yuboring, so‘ng tokenni panelga kiriting. Bot siri va token billing_config jadvalida serverga yopiq holda saqlanadi. Baza administratori ularni o‘qiy oladi. Maxfiy ma’lumotlarni loglarga chiqarmang. Botni almashtirish uchun avval uzing. Muammo bo‘lsa BotFather orqali tokenni bekor qiling.

Administrator hisobga pul tushganini tekshiradi. Bir xil tarif ID uzayadi, boshqa variant tanlansa tasdiq kunidan yangi muddat boshlanadi. Rad etilgan yoki eskirgan to‘lov avtomatik faollashmaydi. Telegramga yetib bormagan chekni paneldan qayta yuboring. Qaror va obuna bitta tranzaksiyada saqlanadi. Orqaga qaytishda botni uzib, ochiq cheklar va tarixni saqlang.

## Bot adminlari

Super admin → Bot adminlari orqali asosiy hisobni ulang. Faqat bot egasi botni uzadi yoki yordamchini boshqaradi. Yordamchi taklifini shaxsiy kanalda bering. Taklif 15 daqiqa amal qiladi. Botga buyruq kelgach hisobni tekshirib, xabarlarni alohida yoqing. Yordamchilarga chek va mijoz kontaktlarisiz qisqa xabar yuboriladi. Telegram qarorlarini faqat asosiy chat qabul qiladi. Bot uzilganda yordamchilar va takliflar bekor bo‘ladi.
