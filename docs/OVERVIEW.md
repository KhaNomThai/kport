# KPort: สรุปโปรเจกต์ฉบับละเอียด

เอกสารนี้อธิบายว่า KPort คืออะไร ใช้งานอย่างไร และข้างในทำงานอย่างไร ณ เวอร์ชัน **v0.3.0** (2026-12-19)
ใช้แทนแผนโปรเจกต์และชุด prompt ที่ใช้ตอนเริ่มสร้าง ซึ่งลบออกไปแล้วเพราะทำครบทุกข้อแล้ว
ถ้าต้องการฉบับภาษาอังกฤษสำหรับคนภายนอก ให้อ่าน [README](../README.md) ส่วนรายการสิ่งที่เปลี่ยนในแต่ละเวอร์ชันอยู่ใน [CHANGELOG](../CHANGELOG.md)

## สารบัญ

1. [KPort คืออะไร](#1-kport-คืออะไร)
2. [การใช้งานตั้งแต่ต้นจนจบ](#2-การใช้งานตั้งแต่ต้นจนจบ)
3. [หน้าเว็บและ route ทั้งหมด](#3-หน้าเว็บและ-route-ทั้งหมด)
4. [สถาปัตยกรรม](#4-สถาปัตยกรรม)
5. [Tech stack](#5-tech-stack)
6. [Data model](#6-data-model)
7. [Calculation engine](#7-calculation-engine)
8. [ราคาหุ้นและค่าเงิน](#8-ราคาหุ้นและค่าเงิน)
9. [Import และ Export](#9-import-และ-export)
10. [Security](#10-security)
11. [โครงสร้างโฟลเดอร์](#11-โครงสร้างโฟลเดอร์)
12. [Testing และ CI](#12-testing-และ-ci)
13. [Deploy และการดูแลระบบ](#13-deploy-และการดูแลระบบ)
14. [ข้อจำกัดที่รู้อยู่แล้วและงานต่อไป](#14-ข้อจำกัดที่รู้อยู่แล้วและงานต่อไป)
15. [ประวัติการพัฒนา](#15-ประวัติการพัฒนา)

---

## 1. KPort คืออะไร

KPort เป็นเว็บติดตามพอร์ตหุ้นและ ETF สหรัฐฯ ส่วนตัว สร้างมาแทน Google Sheet "Portfolio Tracker"

**ปัญหาที่แก้:** โบรกเกอร์และ Google Finance แสดงพอร์ตหุ้นสหรัฐฯ เป็นดอลลาร์ แต่คนที่ลงทุนจากไทยอยากรู้ว่าใส่เงินไปกี่**บาท** และตอนนี้มีมูลค่ากี่บาท
กำไรขาดทุนในรูปบาทมีสองส่วน ส่วนแรกมาจากราคาหุ้น อีกส่วนมาจากค่าเงิน USD/THB ที่เปลี่ยนไป KPort แยกสองส่วนนี้ให้เห็นชัด

**หลักการสำคัญ:**

- **Transaction ledger เป็นแหล่งข้อมูลจริงเพียงแหล่งเดียว** ระบบเก็บแค่รายการซื้อขาย ส่วน holdings, ต้นทุน และกำไร**คำนวณใหม่ทุกครั้ง** ไม่เก็บลงฐานข้อมูล ตัวเลขจึงไม่มีทางไม่ตรงกับรายการซื้อขาย
- **ทุกรายการบันทึกอัตรา USD/THB ของวันที่ซื้อขาย** ต้นทุนเป็นบาทจึงตรงกับเงินบาทที่จ่ายไปจริง
- **ใช้วิธี average cost** แยกคำนวณทีละ symbol ตามลำดับวันที่
- **แสดงผลเป็นบาท** มีดอลลาร์ประกอบ และ export กลับไปเป็น Excel ได้

**ผู้ใช้:** ตอนนี้ใช้คนเดียว แต่ฐานข้อมูลออกแบบให้หลายคนใช้ได้ ข้อมูลของแต่ละคนแยกกันด้วย Row Level Security
**URL:** https://kport.kulac.dev (สมัครเองได้ด้วย username + password)

---

## 2. การใช้งานตั้งแต่ต้นจนจบ

```mermaid
flowchart LR
    L["Sign up / Login<br/>(username + password)"] --> I["Import CSV<br/>จาก Google Sheet"]
    L --> T["เพิ่มรายการเอง<br/>/portfolios/[id]/transactions"]
    I --> D["Dashboard"]
    T --> D
    D --> P["Update prices<br/>หรือใส่ราคาเอง"]
    P --> D
    D --> E["Export<br/>Excel / CSV / JSON"]
```

1. **สมัคร** ที่ `/signup` ด้วย username + password (ไม่ต้องใช้อีเมล) แล้ว **login** ที่ `/login` ด้วย username หรืออีเมลที่ผูกไว้ เบราว์เซอร์จะเสนอให้จำรหัสผ่านเพราะฟอร์มมี `autocomplete` ที่ถูกต้อง และ session อยู่ใน cookie จึงไม่ต้อง login ใหม่ทุกครั้ง ผูกอีเมลได้ทีหลังที่ `/account`
   หลัง login จะเข้าหน้า `/portfolios` (ภาพรวมทุกพอร์ต + ยอดรวม) สร้างพอร์ตเพิ่มได้ที่หน้านี้ และเปลี่ยนชื่อหรือลบพอร์ตได้จากปุ่ม **Settings** ในหน้าพอร์ต ทุกหน้าใต้ `/portfolios`, `/quote` และ `/account` ต้อง login
   แต่ละพอร์ตมี ledger แยกกัน ต้นทุนเฉลี่ยและการเช็กขายเกินจำนวนจึงคิดแยกต่อพอร์ต
2. **ใส่ข้อมูลครั้งแรก** ที่ `/portfolios/[id]/import` (ข้อมูลเข้าพอร์ตที่เปิดอยู่) ทำได้สองแบบ:
   - วาง/เลือกไฟล์ CSV จากแท็บ "Transactions" ของ Google Sheet แล้วดู preview ก่อนกดยืนยัน ในตารางจะมีป้ายบอกทุกแถวว่าเป็น `new`, `duplicate` หรือ `error`
   - นำเข้าแท็บ "Tickers" เพื่อใส่ sector และประเภท (Stock/ETF) ของแต่ละ symbol
   - import ไฟล์เดิมซ้ำได้ แถวที่มีอยู่แล้วจะถูกข้ามไปเอง
3. **บันทึกการซื้อขายใหม่** ที่ `/portfolios/[id]/transactions` กรอกวันที่, BUY/SELL, symbol, จำนวนหุ้น (ทศนิยมได้ถึง 7 ตำแหน่งขึ้นไป), ราคา USD, ค่าธรรมเนียม USD และอัตรา USD/THB ของวันนั้น
   - ช่อง Symbol เป็นช่องค้นหาหุ้น/ETF ตลาด US พอเลือกแล้วระบบจะเติมชื่อ ประเภท sector และ exchange ให้ และเติมราคาล่าสุดให้ด้วยถ้าวันที่ของรายการเป็นวันนี้
   - ถ้าเป็น symbol ใหม่ ฟอร์มจะแสดงช่องชื่อ ประเภท และ sector ให้แก้ได้
   - แก้ไขหรือลบรายการเก่าได้ แต่ถ้าการแก้ไขทำให้รายการ SELL ที่ตามมาขายเกินจำนวนที่ถืออยู่ ระบบจะปฏิเสธ
4. **ดู Dashboard** ของพอร์ตที่ `/portfolios/[id]` (หัวข้อ 3 อธิบายว่ามีส่วนไหนบ้าง)
   - **ค้นหาหุ้น** จากช่องค้นหาบนแถบด้านบน เปิดหน้า `/quote/[symbol]` ได้ ในหน้านี้มีราคา, Key stats, About, ข่าว 7 วันล่าสุด และ "Your position" ที่บอกว่าถือหุ้นตัวนี้ในแต่ละพอร์ตเท่าไร กด **+ Add** เพื่อเปิดฟอร์มเพิ่มรายการในพอร์ตนั้น
5. **อัปเดตราคา** ทำได้สามทาง:
   - กดปุ่ม **Update prices** จะดึงราคาเฉพาะหุ้นที่เราถืออยู่ ราคาที่ดึงมาไม่ถึง 15 นาทีจะไม่ดึงซ้ำ
   - ระบบอัปเดตเองทุกวันทำการตอน 05:00 เวลาไทย ซึ่งเป็นช่วงหลังตลาดสหรัฐฯ ปิด
   - ถ้า symbol ไหน Finnhub ไม่มีราคา ให้**ใส่ราคาเอง** (manual override) ราคาที่ใส่เองจะใช้ก่อนราคาตลาดเสมอ จนกว่าจะลบออก
6. **Export** ผ่านเมนู Export มีให้เลือก:
   - Excel (`.xlsx`) มี 3 sheet คือ Summary, Holdings และ Transactions
   - CSV ของ transactions หรือ holdings แบบ UTF-8 มี BOM จึงเปิดใน Excel แล้วภาษาไม่เพี้ยน
   - JSON backup ที่นำกลับเข้ามาทาง `/import` ได้

---

## 3. หน้าเว็บและ route ทั้งหมด

| Path                  | ประเภท                     | ทำอะไร                                                                    | ต้อง login                                    |
| --------------------- | -------------------------- | ------------------------------------------------------------------------- | --------------------------------------------- |
| `/`                   | Page                       | หน้าแรกสั้นๆ มีปุ่มไป `/portfolios`                                        | ไม่                                           |
| `/login`              | Page + Server Action       | ฟอร์ม login (username หรืออีเมล + password); `/signup` คือฟอร์มสมัคร      | ไม่                                           |
| `/auth/callback`      | Route Handler              | ยืนยันอีเมลที่ผูกจาก `/account` (แลก code แบบ PKCE)                       | ไม่                                           |
| `/portfolios`         | Page + Server Actions      | ภาพรวมทุกพอร์ต + ยอดรวม, สร้างพอร์ต                                       | ใช่                                           |
| `/portfolios/[id]`    | Page + Server Actions      | Dashboard ของพอร์ต, อัปเดตราคา, ใส่ราคาเอง, เปลี่ยนชื่อ/ลบพอร์ต           | ใช่                                           |
| `…/[id]/transactions` | Page + Server Actions      | ตาราง ledger, เพิ่ม/แก้/ลบ                                                | ใช่                                           |
| `…/[id]/import`       | Page + Server Actions      | อัปโหลดไฟล์ → preview → commit                                            | ใช่                                           |
| `/quote/[symbol]`     | Page                       | ข้อมูลหุ้น: ราคา, stats, about, ข่าว, position ในแต่ละพอร์ต, ปุ่ม Add       | ใช่                                           |
| `/api/search`         | Route Handler (GET)        | `?q=` ค้นหาหุ้น/ETF ตลาด US, 5 ผลแรกมีราคา (ใช้กับช่องค้นหา)               | ใช่                                           |
| `/api/chart`          | Route Handler (GET)        | `?symbol=&range=1D…5Y` ราคาย้อนหลังจาก Twelve Data ให้กราฟในหน้าหุ้น       | ใช่                                           |
| `/api/security`       | Route Handler (GET)        | `?symbol=` ชื่อ/ประเภท/sector/exchange + ราคาล่าสุด ไว้เติมฟอร์ม           | ใช่                                           |
| `/api/prices/refresh` | Route Handler (GET/POST)   | POST จากผู้ใช้: refresh symbol ของตัวเอง / GET จาก cron: refresh ทุก symbol | session หรือ `CRON_SECRET`                    |
| `/api/export`         | Route Handler (GET)        | สร้างไฟล์ xlsx / csv / json ของพอร์ตเดียว `?type=…&portfolio=<id>`        | ใช่                                           |
| `/api/health`         | Route Handler (GET)        | ตอบ `{status, commit, time}` ไว้เช็คว่าเว็บยังทำงานและ deploy commit ไหน  | ไม่                                           |

**ส่วนประกอบของ Dashboard:**

- **Hero:** มูลค่าพอร์ตเป็นบาท, total gain (unrealized + realized) และการเปลี่ยนแปลงวันนี้ % ของ total gain หารด้วยเงินที่ลงไปทั้งหมด (ผลรวม BUY ทุกรายการเป็นบาท) ไม่ใช่ต้นทุนที่ยังถืออยู่ ขายออกไปเยอะแล้ว % จึงไม่พุ่งเกินจริง
- **KPI cards:** ต้นทุน, unrealized gain, realized gain, return % (บาทและดอลลาร์) และ avg buy FX
- **Allocation strip:** แถบสัดส่วนของแต่ละหุ้น
- **Where the gain comes from:** แยกกำไรว่ามาจากราคาหุ้นเท่าไร และมาจากค่าเงินเท่าไร
- **Allocation by sector / asset type**
- **Best & worst performers** และ **Biggest moves today**
- **Holdings table:** เรียงตามคอลัมน์ได้ มีแถว total และมีป้ายบอกที่มาของราคา (market / manual / none)
- **Money invested per month:** กราฟแท่งเงินที่ลงทุนแต่ละเดือนเป็นบาท (Recharts)
- **Empty state:** ถ้ายังไม่มีรายการ จะชวนไปหน้า import

---

## 4. สถาปัตยกรรม

```mermaid
flowchart LR
    U[Browser] -->|"pages, Server Actions"| N["Next.js on Vercel"]
    C["Vercel Cron<br/>22:00 UTC Mon-Fri"] -->|"GET + CRON_SECRET"| R["/api/prices/refresh"]
    N --- R
    N -->|"user session, RLS"| DB[("Supabase Postgres")]
    N -->|"username + password"| A["Supabase Auth"]
    R -->|"secret key: price cache"| DB
    R -->|quotes| F[Finnhub]
    R -->|"USD/THB"| X[Frankfurter]
```

**ข้อมูลไหลอย่างไรเวลาเปิด Dashboard:**

1. `src/proxy.ts` (ใน Next.js 16 คือ middleware เดิม) รันก่อนทุก request โดย refresh session cookie ของ Supabase และพาคนที่ยังไม่ login ออกจากหน้าที่ต้อง login
2. **Server Component** ของหน้าเรียก `loadPortfolio()` ใน `src/lib/data/portfolio.ts` ซึ่งดึง transactions, securities, quotes, manual prices และ FX ด้วย **session ของผู้ใช้** RLS จึงกรองให้เหลือแค่แถวของผู้ใช้คนนั้นเอง
3. `resolveQuotes()` เลือกราคาของแต่ละ symbol ตามลำดับ: ราคาที่ใส่เอง → ราคาตลาดใน cache → ไม่มีราคา
4. **Calc engine** (`src/lib/calc`) ซึ่งเป็น pure function ไม่มี I/O คำนวณ holdings, summary และยอดเงินลงทุนรายเดือน
5. ส่ง HTML ที่ render เสร็จแล้วไปที่ browser มีแค่ส่วนที่ต้องโต้ตอบเท่านั้นที่เป็น Client Component เช่นตารางที่เรียงได้ กราฟ และฟอร์ม

**เวลาแก้ข้อมูล:** ทุก mutation เป็น **Server Action** ซึ่งก็คือ POST endpoint สาธารณะ จึงต้องตรวจซ้ำบน server ทุกครั้ง:
Zod validate input → โหลด ledger ทั้งหมด → ลองใส่การเปลี่ยนแปลงแล้ว replay ทั้ง ledger (`checkLedgerChange`) → ถ้าผ่านค่อยเขียนลง DB → `revalidatePath` ให้หน้าที่เกี่ยวข้องโหลดตัวเลขใหม่

**เหตุผลเบื้องหลังการออกแบบ:**

- **Calc engine แยกเป็น pure function** ทำให้ test ได้ครบโดยไม่ต้องมี DB หรือ network และ dashboard กับ export ใช้ engine ตัวเดียวกัน ตัวเลขจึงตรงกันเสมอ
- **`src/lib/data` เป็นที่เดียวที่คุยกับ DB** ถ้าต้องแก้ query ก็รู้ว่าต้องไปแก้ที่ไหน
- **ราคาเป็น cache ที่ทุกคนใช้ร่วมกัน** (ตาราง `quotes`, `fx_rates`) และมีแต่ server เท่านั้นที่เขียนได้ ผ่าน secret key API key จึงไม่หลุดไปถึง browser และผู้ใช้หลายคนที่ถือหุ้นตัวเดียวกันก็ไม่ต้องยิง API ซ้ำ
- **Export ทำใน Route Handler** library SheetJS ที่ขนาดใหญ่จึงไม่ถูกส่งไปที่ browser

---

## 5. Tech stack

| ชั้น       | เทคโนโลยี                                      | เวอร์ชัน                     | ใช้ทำอะไร / ทำไมเลือก                                                                          |
| ---------- | ---------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------- |
| Framework  | **Next.js** (App Router, `src/`)               | 16.5                         | ทั้ง frontend และ backend อยู่ใน repo เดียว, Server Components, Server Actions, Route Handlers |
| UI library | **React**                                      | 19.3                         | มากับ Next.js                                                                                  |
| ภาษา       | **TypeScript** (strict)                        | 5                            | จับ bug ตั้งแต่ตอน compile โดยเฉพาะ type ของ DB ที่ generate มาจาก schema                      |
| Styling    | **Tailwind CSS**                               | 4.3                          | เขียน style ใน className, รองรับ dark mode และ responsive ได้ง่าย                              |
| Charts     | **Recharts**                                   | 3.11                         | กราฟเงินลงทุนรายเดือน                                                                          |
| Database   | **Supabase Postgres**                          | —                            | Postgres จริง มี RLS และมี free tier                                                           |
| Auth       | **Supabase Auth** ผ่าน `@supabase/ssr`         | ssr 0.12 / js 2.120          | password login และ session ใน cookie ใช้ได้ทั้ง Server Component และ proxy                         |
| Migrations | **Supabase CLI**                               | 3.7                          | schema อยู่ใน `supabase/migrations` และติดตามใน git                                            |
| Validation | **Zod**                                        | 4.6                          | schema เดียวกันใช้ได้ทั้งฟอร์มใน browser และ Server Action                                     |
| เลขเงิน    | **decimal.js**                                 | 10.6                         | ไม่มีปัญหา float (`0.1 + 0.2 ≠ 0.3`) ซึ่งสำคัญกับหุ้นที่เป็นเศษส่วนและเงิน                     |
| CSV        | **PapaParse**                                  | 5.7                          | parse CSV ที่มี quote, comma และแถวว่าง                                                        |
| Excel      | **SheetJS (xlsx)**                             | 0.20.3 (จาก CDN ของ SheetJS) | ตัวบน npm ค้างที่ 0.18.5 และมี security advisory จึงติดตั้งจาก CDN ทางการ                       |
| ราคาหุ้น   | **Finnhub** quote API                          | —                            | free tier 60 calls/นาที มี price และ previous close                                            |
| กราฟราคา   | **Twelve Data** time_series                    | —                            | free 8 calls/นาที, 800/วัน มีทั้ง intraday และรายวัน (candle ของ Finnhub ต้องเสียเงิน)            |
| ค่าเงิน    | **Frankfurter** API                            | —                            | ฟรีและไม่ต้องใช้ key ใช้อัตรา ECB                                                              |
| Testing    | **Vitest** + coverage-v8                       | 5.1                          | เร็วและใช้ config ร่วมกับ TypeScript ได้                                                       |
| Quality    | **ESLint** (eslint-config-next), **Prettier**  | 10 / 3.10                    | lint และ format ให้เหมือนกันทั้ง repo                                                          |
| CI         | **GitHub Actions**                             | —                            | รัน lint, typecheck, test และ build ทุก push และ PR                                            |
| Hosting    | **Vercel** + Vercel Cron                       | —                            | deploy อัตโนมัติจาก `main` และมี preview URL ทุก PR                                            |
| DNS        | **Cloudflare**                                 | —                            | CNAME `kport` แบบ DNS only (เมฆสีเทา) ชี้ไป Vercel                                             |

**ฟอนต์:** IBM Plex Sans
**ไม่ได้ใช้ shadcn/ui** แม้ในแผนจะระบุไว้ว่าเป็นตัวเลือก เพราะ component ที่ต้องใช้มีไม่มาก เขียนด้วย Tailwind ตรงๆ ง่ายกว่า

---

## 6. Data model

schema อยู่ใน `supabase/migrations/` ส่วน type ฝั่ง TypeScript generate ด้วย `npm run db:types` ไปไว้ที่ `src/types/database.ts`

| Table           | Key                       | เก็บอะไร                                                                                                                      | ใครเข้าถึงได้                                     |
| --------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `portfolios`    | `id`                      | พอร์ตของผู้ใช้ มีได้หลายพอร์ต (ตอนสมัครสร้าง MyPort ให้) ชื่อห้ามซ้ำในผู้ใช้คนเดียวกัน, `ledger_version` นับว่า ledger ถูกเขียนไปกี่ครั้ง | เจ้าของ                                           |
| `securities`    | (`user_id`, `symbol`)     | ชื่อ, `asset_type` (Stock/ETF), sector, exchange ของแต่ละ symbol                                                              | เจ้าของ                                           |
| `transactions`  | `id`                      | `trade_date`, `type` (BUY/SELL), `symbol`, `quantity` numeric(20,10), `price_usd`, `fee_usd`, `usd_thb`, `note`, `import_hash`, `seq` (ลำดับที่บันทึก) | เจ้าของ                                           |
| `manual_prices` | (`user_id`, `symbol`)     | ราคาและ prev close ที่ผู้ใช้ใส่เอง                                                                                            | เจ้าของ                                           |
| `quotes`        | `symbol`                  | cache ราคาตลาด: `price`, `prev_close`, `fetched_at`                                                                           | อ่าน: ทุกคนที่ login / เขียน: server (secret key) |
| `fx_rates`      | `pair` (เช่น `USDTHB`)    | cache อัตราแลกเปลี่ยน                                                                                                         | อ่าน: ทุกคนที่ login / เขียน: server (secret key) |
| `rate_limits`   | `key` (เช่น `sign-in:<IP>`) | ตัวนับจำนวนครั้งที่ sign in / sign up ต่อ IP ในแต่ละช่วงเวลา (ผ่าน function `hit_rate_limit`)                              | server (secret key) เท่านั้น                      |

**รายละเอียดที่ควรรู้:**

- ทุกตารางของผู้ใช้มี `user_id default auth.uid()` และ RLS policy `(select auth.uid()) = user_id` ครบทั้ง select, insert, update และ delete
- `check` constraint กันข้อมูลเสียตั้งแต่ระดับ DB เช่น `quantity > 0`, `price_usd > 0`, `fee_usd >= 0`, symbol ต้องเป็นตัวพิมพ์ใหญ่ และ type ต้องเป็น BUY หรือ SELL เท่านั้น
- unique index `(portfolio_id, import_hash)` กัน import แถวเดียวกันซ้ำในพอร์ตเดียวกันในระดับ DB (ไฟล์เดียวกัน import เข้าคนละพอร์ตได้)
- `seq` เป็น identity column: ledger เก็บแค่วันที่ไม่มีเวลา ลำดับที่บันทึกจึงใช้แทนลำดับที่เกิดขึ้นจริงภายในวันเดียวกัน แถวที่ import พร้อมกันได้ seq ตามลำดับแถวในไฟล์ ส่วนแก้ไขรายการเดิม seq ไม่เปลี่ยน
- **เขียน ledger แบบ atomic:** การบันทึก ลบ และ import ทุกครั้งผ่าน function `write_ledger` แอปอ่าน `ledger_version` ก่อนแล้วจึงอ่าน ledger, ตรวจด้วย calc engine แล้วส่ง version ที่ตรวจไปกับการเขียน `write_ledger` จะเขียนก็ต่อเมื่อ version ยังเท่าเดิม (แล้วบวก 1) ทั้งหมดใน transaction เดียว ถ้ามีอีกแท็บเขียนแทรกเข้ามา จะได้ error `40001` แล้ว `withLedger` (`src/lib/data/transactions.ts`) อ่านและตรวจใหม่สูงสุด 3 รอบ สองแท็บจึงขายเกินจำนวนที่ถือด้วยกันไม่ได้อีก
- PostgREST ตอบกลับได้ไม่เกิน `max_rows` (1000) ต่อครั้ง ทุกการอ่าน ledger จึงผ่าน `selectAll` (`src/lib/data/paging.ts`) ที่อ่านทีละหน้าจนครบตาม `count`
- foreign key `(portfolio_id, user_id)` ทำให้ transaction อ้างอิงพอร์ตของคนอื่นไม่ได้
- `trade_date` เป็น `date` ธรรมดา ฝั่งโค้ดใช้ string `YYYY-MM-DD` ตลอด ไม่แปลงผ่าน UTC เพื่อไม่ให้วันที่เลื่อน
- **ไม่มีตาราง holdings** เพราะ holdings คำนวณจาก transactions เสมอ

---

## 7. Calculation engine

อยู่ที่ `src/lib/calc/` เป็น pure function ทั้งหมดและใช้ `decimal.js` ทุกจุด (อ่านเพิ่มที่ `src/lib/calc/README.md`)

| Function                | Input → Output                                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `validateTransactions`  | ledger → error ถ้ามีรายการที่ขายเกินจำนวนที่ถืออยู่                                                              |
| `computePositions`      | ledger → shares, costUSD, costTHB และ realized ของแต่ละ symbol (replay ตาม `ledgerOrder`: วันที่ แล้วตาม `seq` ภายในวัน แถวที่ยังไม่ได้บันทึกต่อท้ายวันโดยให้ BUY มาก่อน) |
| `heldSymbols`           | หลาย ledger → symbol ที่ยังถืออยู่ คิดจากจำนวนสุทธิเท่านั้น ไม่ throw แม้ ledger ผิด (ใช้กับ cron)               |
| `computeHoldings`       | positions + ราคา + fxNow → value, unrealized, ส่วนที่มาจากราคา/ค่าเงิน, today, return % และ weight              |
| `computeSummary`        | holdings → ยอดรวมของทั้งพอร์ต, avg buy FX และ allocation                                                         |
| `monthlyInvested`       | ledger → ผลรวมเงินที่ใช้ BUY เป็นบาท แยกตาม `YYYY-MM`                                                            |

**สูตรหลัก (average cost):**

```
BUY  q @ p, fee, fx:  shares += q;  costUSD += q·p + fee;  costTHB += (q·p + fee)·fx
SELL q @ p, fee, fx:  f = q / shares
                      realizedUSD += (q·p − fee) − costUSD·f
                      realizedTHB += (q·p − fee)·fx − costTHB·f
                      shares −= q;  costUSD −= costUSD·f;  costTHB −= costTHB·f

valueTHB       = shares · priceNow · fxNow
unrealizedTHB  = valueTHB − costTHB
  จากราคาหุ้น   = (valueUSD − costUSD) · fxNow
  จากค่าเงิน    = costUSD · fxNow − costTHB          (สองส่วนนี้รวมกันได้ unrealizedTHB พอดี)
today THB      = shares · (priceNow − prevClose) · fxNow
```

**การปัดเศษ:** ปัดเฉพาะตอนแสดงผล ใน card แสดง THB 0 ตำแหน่ง ในตาราง 2 ตำแหน่ง, USD 2 ตำแหน่ง, จำนวนหุ้นในหน้า holdings 4 ตำแหน่ง และในหน้า transactions 7 ตำแหน่ง
README มีตัวอย่างที่คำนวณด้วยมือไว้ (ซื้อ 10 หุ้น แล้วขาย 4 หุ้น)

---

## 8. ราคาหุ้นและค่าเงิน

ไฟล์อยู่ที่ `src/lib/prices/`

- `finnhub.ts`: `getQuote`, `searchSymbols`, `getProfile`, `getMetrics`, `getNews` แต่ละตัวมี parser แยก (`parseSearch` ฯลฯ) ที่ test ด้วย fixture JSON ได้ ถ้าเจอ 429 จะโยน `RateLimitError`
- `twelvedata.ts`: `getTimeSeries` (ราคาย้อนหลังสำหรับกราฟ เพราะ candle ของ Finnhub ต้องเสียเงิน) และ `sliceRange` ตัดช่วง 1D/5D/1M/6M/YTD/1Y/5Y โดยนับย้อนจากวันทำการล่าสุดในข้อมูล ไม่ใช่จากวันนี้ (วันหยุดจะได้ยังเห็นข้อมูลครบ) ช่วงรายวันเริ่มที่ราคาปิดก่อนช่วงหนึ่งวัน เพื่อใช้เป็นฐานคิด % change
- `market.ts`: ครอบฟังก์ชันข้างบนด้วย `"use cache"` ของ Next.js (เปิด `cacheComponents` อยู่แล้ว) แคชใช้ร่วมกันทุก user และไม่แคช error: ผลค้นหา, profile และ metrics เก็บ 1 วัน, ข่าว 30 นาที, quote ของหน้าหุ้น/ช่องค้นหา 5 นาที (ส่วน Dashboard ยังใช้ตาราง `quotes` เหมือนเดิม) ใช้ "use cache" แทนตารางใหม่ เพราะข้อมูลพวกนี้ไม่ใช่ข้อมูลของผู้ใช้ หายไปก็แค่ดึงใหม่ ส่วนกราฟราคา: แท่ง 5 นาทีของ 1D แคช 5 นาที, แท่ง 30 นาทีของ 5D แคช 30 นาที และ series รายวัน 5 ปีชุดเดียวที่ใช้ตัดช่วง 1M–5Y แคช 6 ชั่วโมง
  - **ข้อควรระวัง:** ใน production build, Next.js จะเปลี่ยน message ของ error ที่ throw ออกจากฟังก์ชัน `"use cache"` เป็นข้อความกลางๆ จึงแยก 429 จาก error อื่นไม่ได้ `market.ts` เลยให้ 429 ออกจาก cache เป็นค่า `{ rateLimited: true }` (แคชไว้ไม่ถึงนาที) แล้ว throw ใหม่ข้างนอก cache (`limited` / `unlimited`)
- `fx.ts`: `getUsdThb()` ดึงอัตราจาก Frankfurter
- `cache.ts`: `isFresh` และ `staleSymbols` ถือว่าราคาที่ดึงมาไม่ถึง **15 นาที**ยังใช้ได้ `staleSymbols` เรียงตัวที่ไม่เคยดึงก่อน แล้วตามตัวที่เก่าที่สุด เพราะรอบหนึ่ง refresh ได้ไม่เกิน 50 ตัว รอบถัดไปจึงไปถึงตัวที่เหลือ
- `refresh.ts`: `refreshPrices(symbols)` เรียก API ทีละตัวโดยเว้นช่วงระหว่างแต่ละครั้ง และหยุดทันทีเมื่อเจอ 429 แล้วเขียนผลลง `quotes` และ `fx_rates` ด้วย admin client (secret key)
- `resolve.ts`: `resolveQuotes` เลือกระหว่าง manual → market → none ถ้าไม่มีราคาเลย engine จะใช้ avg cost แทน และ UI จะแสดงป้ายเตือน
- ถ้ายังไม่เคยดึง FX มาเลย ระบบจะใช้อัตราของรายการซื้อขายล่าสุดแทน

**Cron:** `vercel.json` ตั้งไว้ที่ `0 22 * * 1-5` (22:00 UTC จันทร์–ศุกร์ หรือ 05:00 เวลาไทย) ซึ่งหลังตลาดสหรัฐฯ ปิดแล้ว ทั้งช่วงที่ใช้ EST และ EDT
Vercel เรียก `GET /api/prices/refresh` พร้อมส่ง header `Authorization: Bearer $CRON_SECRET` มาด้วย route จะเทียบค่า secret แบบ constant-time แล้ว refresh ทุก symbol ที่มีคนถืออยู่ (หาด้วย `heldSymbols` ต่อพอร์ต ledger ที่ผิดของคนหนึ่งจึงไม่ทำให้ cron ของทุกคนพัง)

---

## 9. Import และ Export

### Import (`src/lib/import/`, `src/app/portfolios/[id]/import/`)

`parseImportCsv` ดู header เพื่อเดาว่าไฟล์เป็นรูปแบบไหน:

| Format    | มาจาก                                       | ตัวอย่าง header                                       |
| --------- | ------------------------------------------- | ----------------------------------------------------- |
| `sheet`   | แท็บ "Transactions" ใน Google Sheet         | Date, Type, Symbol, Price (USD), USD/THB on trade date |
| `kport`   | ไฟล์ CSV ที่ KPort export ออกมา             | date, type, symbol, price_usd, fee_usd, usd_thb       |
| `tickers` | แท็บ "Tickers" ใน Google Sheet              | Symbol, Asset type, Sector, What it is                |
| `backup`  | JSON backup ของ KPort (ไฟล์ขึ้นต้นด้วย `{`) | —                                                     |

- รับตัวเลขที่มีสัญลักษณ์สกุลเงินและ comma คั่นหลักพันได้ และข้ามคอลัมน์ที่ไม่รู้จักกับแถวว่าง
- **กันข้อมูลซ้ำด้วย content hash:** `importHash` สร้าง hash จาก date, type, symbol, quantity และ price (ไม่รวม fee และ fx) โดยแปลงตัวเลขให้อยู่ในรูปเดียวกันก่อน รายการที่พิมพ์เองก็ถูกจับว่าซ้ำได้เหมือนกัน
  ข้อแลกคือถ้ามีสองรายการที่ห้าช่องนี้เหมือนกันในวันเดียวกันจริงๆ ระบบจะเห็นเป็นรายการเดียว
- **ลำดับภายในวัน:** แถวของวันเดียวกันถือว่าเกิดตามลำดับในไฟล์ (preview และ `seq` ใน DB ใช้ลำดับเดียวกัน) ถ้าในไฟล์มี SELL อยู่ก่อน BUY ที่ทำให้มีหุ้นขาย preview จะขึ้นว่าขายเกิน
- ตัวเลขถูกปัดให้เท่ากับทศนิยมของคอลัมน์ (เช่น `price_usd` 6 ตำแหน่ง) ก่อนตรวจ ledger และมีเพดานต่ำกว่าขีดจำกัดของคอลัมน์ แถว Tickers และ securities ใน backup ผ่าน schema `SecurityRow` เดียวกัน (symbol ต้องเป็นรูปแบบ ticker ชื่อยาวเกินจะถูกตัด)
- **Server ไม่เชื่อ preview จาก browser:** `previewImport` และ `commitImport` รับข้อความ CSV ดิบ แล้ว parse ใหม่บน server ทุกครั้ง
- ตอน commit ระบบสร้าง preview ใหม่จาก ledger ล่าสุด (แถวที่จะทำให้ขายเกินถูกตัดออก) แล้ว insert ทุกแถวใน transaction เดียวผ่าน `write_ledger` ถ้า ledger เปลี่ยนระหว่างนั้นจะไม่มีแถวไหนเข้าไปเลย error ที่มีอยู่ก่อนแล้วไม่บล็อกการ import

### Export (`src/lib/export/`, `/api/export`)

- `buildWorkbook` สร้างไฟล์ xlsx มี 3 sheet คือ Summary, Holdings และ Transactions
  ไม่มีหัวตารางตัวหนา เพราะ SheetJS รุ่นฟรีเขียน style ไม่ได้ และไม่มีคอลัมน์ Amount (THB) เพราะต้องคำนวณด้วย float นอก engine
- `transactionsCsv` และ CSV ของ holdings ใส่ BOM ไว้หน้าไฟล์ Excel จึงอ่าน UTF-8 ได้ถูกต้อง
- **กัน formula injection:** ข้อความที่ขึ้นต้นด้วย `= + - @` (เช่นชื่อหรือ sector จากไฟล์ Tickers) จะถูกเติม `'` นำหน้า (`escapeFormulae` ของ PapaParse) Excel จึงแสดงเป็นข้อความแทนการรันสูตร ตัวเลขไม่ถูกแตะ ตอน import จะลบ `'` นี้ออกให้ ไฟล์จึงยัง round-trip ได้ (xlsx ปลอดภัยอยู่แล้ว เพราะ SheetJS เก็บเป็น string cell)
- transactions ใน CSV, xlsx และ JSON backup เรียงตาม `ledgerOrder` import กลับมาลำดับภายในวันจึงเหมือนเดิม
- ledger ที่ผิด (ขายเกิน) ยัง export CSV และ JSON เพื่อสำรองได้ ส่วน xlsx และ holdings CSV ต้องแก้ ledger ก่อน (ตอบ 409)
- `backupJson` รวม transactions, securities และ manual prices ไว้ในไฟล์เดียว
- มี **round-trip test** ยืนยันว่า export แล้ว import กลับมาได้ transactions เหมือนเดิม

---

## 10. Security

| ชั้น          | ทำอะไรไว้                                                                                                               |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Auth          | username + password (map เป็นอีเมลแฝงผ่านตาราง `profiles`), session อยู่ใน cookie, `proxy.ts` refresh session และกั้นหน้าที่ต้อง login, ผูกหรือเปลี่ยนอีเมลต้องใส่รหัสผ่านปัจจุบัน (ตรวจด้วย client ที่ไม่ใช้ cookie แล้ว sign out ทันที) คนที่ได้แค่ session ไปจึงผูกอีเมลของตัวเองไม่ได้ |
| Rate limit    | `src/lib/auth/rate-limit.ts` นับต่อ IP ของผู้ใช้ใน Postgres (`hit_rate_limit`): sign up 5 ครั้ง/ชั่วโมง, การตรวจรหัสผ่าน (login และ /account) 10 ครั้ง/5 นาที ต้องทำเองเพราะ sign up ใช้ admin API ที่ Supabase ไม่จำกัด และ login เรียกจาก server ซึ่ง Supabase เห็นแค่ IP ของ Vercel ถ้าตัวนับพังจะปล่อยผ่าน (fail open) เพื่อไม่ให้ทุกคน login ไม่ได้ |
| Public sign-up | ปิด "Allow new users to sign up" ของ Supabase (local: `enable_signup: false`) เพราะแอปสร้างบัญชีผ่าน admin API เอง ถ้าเปิดไว้ใครก็ยิง `auth.signUp` ด้วย publishable key ข้ามการตรวจของแอปได้ |
| Database      | เปิด RLS ทุกตาราง, `revoke all` จาก `anon`, policy ให้เข้าถึงได้เฉพาะแถวของตัวเอง, cache ราคาให้ผู้ใช้อ่านได้อย่างเดียว |
| Input         | Zod ตรวจทั้งใน browser และใน Server Action และ DB มี `check` constraint อีกชั้น ตัวเลขถูกปัดตามทศนิยมของคอลัมน์และมีเพดาน |
| Error message | Server Action และ route ไม่ส่งข้อความ error ของ Postgres ให้ browser: log ไว้ฝั่ง server แล้วตอบข้อความทั่วไป `src/app/error.tsx` รับ error ที่หลุดมา |
| Business rule | replay ทั้ง ledger ก่อนเขียนทุกครั้ง และเขียนผ่าน `write_ledger` ที่ตรวจ `ledger_version` จึงขายเกินจำนวนที่ถือไม่ได้แม้บันทึกพร้อมกันสองแท็บ ถ้า ledger ผิดมาจากก่อนหน้านี้ ทุกหน้ายังเปิดได้ หน้า Transactions บอกว่าต้องแก้แถวไหน และการแก้ที่ไม่เพิ่ม error ใหม่ยังทำได้ |
| Secrets       | key อยู่ใน `.env.local` และใน env ของ Vercel เท่านั้น มีแค่ค่า `NEXT_PUBLIC_*` ที่ไปถึง browser                          |
| Secret key    | `SUPABASE_SECRET_KEY` ข้าม RLS ได้ จึงใช้ผ่าน `src/lib/supabase/admin.ts` เท่านั้น: เขียน cache ราคา, cron, สร้างบัญชี (sign up), หา email จาก username ตอน login และนับ rate limit ทุกจุดรับแค่ค่าที่ validate แล้ว (username ผ่าน regex, IP จาก header ของ Vercel) |
| Cron          | ต้องมี `CRON_SECRET` และเทียบค่าแบบ constant-time                                                                       |
| HTTP headers  | `next.config.ts` ใส่ CSP (`frame-ancestors`, `base-uri`, `form-action`, `object-src`), HSTS, `nosniff`, Referrer-Policy และ Permissions-Policy |
| Repo          | ไฟล์ที่มีข้อมูลการซื้อขายจริง (golden fixture) อยู่ใน `.gitignore` และสแกน history แล้วไม่พบ key                        |

**ทดสอบ RLS:** `supabase/tests/rls_check.sql` สร้าง user ขึ้นมาสองคนแล้วพิสูจน์ว่าแต่ละคนอ่านหรือเขียนแถวของอีกคนไม่ได้ (รวมผ่าน `write_ledger`) client แตะ `rate_limits` และ `hit_rate_limit` ไม่ได้ และ `seq` เรียงตามลำดับที่บันทึก ส่วน `supabase/tests/ledger_check.sql` ตรวจว่า `write_ledger` ปฏิเสธ version เก่า, insert ตามลำดับ, ข้าม import ซ้ำ และแก้/ลบตาม id ได้ ทั้งสอง script รันใน transaction ที่ rollback ทิ้งตอนจบ จึงไม่เหลือข้อมูลค้าง และ CI รันทั้งสองไฟล์ทุก PR

---

## 11. โครงสร้างโฟลเดอร์

```
src/
  app/
    (auth)/login/        หน้า login + Server Action signIn/signUp
    (auth)/signup/       หน้าสมัคร
    account/             ดู username และผูกอีเมล (ต้องใส่รหัสผ่านปัจจุบัน)
    auth/callback/       ยืนยันอีเมลที่ผูก
    portfolios/          ภาพรวมทุกพอร์ต + action สร้าง/เปลี่ยนชื่อ/ลบพอร์ต
      [id]/              layout (ตัวสลับพอร์ต, แท็บ, Export, Settings) + dashboard
        transactions/    page, transaction-form, transactions-view, actions
        import/          page, import-view, actions
    api/prices/refresh/  refresh cache ราคา (ผู้ใช้กดเอง / cron)
    api/export/          xlsx / csv / json
    api/health/          liveness check
  components/            ExportMenu, SignOutButton
  lib/
    calc/                calculation engine (pure, ไม่มี I/O) + tests
    data/                query ทั้งหมดที่คุยกับ Supabase (loadPortfolio, listTransactions, ...)
    prices/              Finnhub, Frankfurter, cache, refresh, resolve
    import/              parse CSV, preview, import hash
    export/              csv, json, xlsx builders
    transactions/        Zod schema ของฟอร์ม + ตรวจ ledger
    supabase/            client ของ browser, server, proxy และ admin + อ่าน env
  types/                 database.ts (generated), portfolio types
  proxy.ts               session + route guard
supabase/
  migrations/            schema + RLS
  tests/rls_check.sql    ทดสอบว่าผู้ใช้แต่ละคนเห็นแค่ข้อมูลของตัวเอง
  tests/ledger_check.sql ทดสอบว่า write_ledger เขียนแบบ atomic และปฏิเสธ version เก่า
tests/
  golden.test.ts         เทียบกับตัวเลขจาก Google Sheet จริง
  smoke.test.ts
  fixtures/              (gitignored) ข้อมูลการซื้อขายจริง
.github/workflows/ci.yml
vercel.json              cron
next.config.ts           security headers
```

---

## 12. Testing และ CI

| ประเภท           | ไฟล์                                  | ตรวจอะไร                                                                                                       |
| ---------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Unit: engine     | `src/lib/calc/calc.test.ts`           | average cost, การขาย, fee, การขายเกินจำนวน, ส่วนที่มาจากราคา + ค่าเงินรวมกันได้ unrealized พอดี (property test) |
| Unit: ledger     | `src/lib/transactions/*.test.ts`      | การแก้หรือลบรายการเก่าที่ทำให้ SELL ทีหลังขายเกินจำนวน                                                          |
| Unit: import     | `src/lib/import/import.test.ts`       | ทุก format, ตัวเลขที่มีสัญลักษณ์และ comma, ข้อมูลซ้ำ                                                           |
| Unit: prices     | `src/lib/prices/prices.test.ts`       | mock `fetch`, 429, อายุของ cache, การเลือกราคา                                                                 |
| Unit: export     | `src/lib/export/export.test.ts`       | xlsx, csv, json และ round-trip                                                                                 |
| Golden           | `tests/golden.test.ts`                | replay รายการซื้อขายจริง 33 รายการ แล้วเทียบกับ Google Sheet (cost ฿59,006.16 / value ฿64,437.32 / gain +฿5,431.16) |
| RLS              | `supabase/tests/rls_check.sql`        | ผู้ใช้แต่ละคนเห็นแค่ข้อมูลของตัวเอง                                                                            |
| Ledger (SQL)     | `supabase/tests/ledger_check.sql`     | `write_ledger` ปฏิเสธ version เก่า, ลำดับ insert, import ซ้ำ, แก้/ลบตาม id                                    |

- ตอนนี้มี **122 tests** ผ่านทั้งหมด
- golden test จะ **skip ใน CI** เพราะ fixture เป็นข้อมูลจริงและไม่อยู่ใน git ไฟล์ต้นฉบับอยู่แค่ในเครื่อง (`tests/fixtures/sheet-transactions.csv`) ควรเก็บสำรองไว้เอง
- **CI** (`.github/workflows/ci.yml`) มีสอง job: `check` รัน `npm ci` → lint → typecheck → test → build (ตอน build ไม่มี secret ใดๆ เพื่อยืนยันว่า build ได้แม้ env จะว่าง) และ `db` เปิด Postgres ของ Supabase ใน Docker (`supabase db start` ซึ่งรันทุก migration) แล้วรัน SQL ทุกไฟล์ใน `supabase/tests/` migration ที่พังหรือ RLS ที่หลุดจึงถูกจับได้ก่อน merge

**คำสั่งที่ใช้บ่อย:**

| คำสั่ง                                 | ทำอะไร                                    |
| -------------------------------------- | ----------------------------------------- |
| `npm run dev`                          | dev server ที่ http://localhost:3000       |
| `npm run lint` / `npm run typecheck`   | ESLint / `tsc --noEmit`                   |
| `npm test` / `npm run coverage`        | Vitest / พร้อม coverage                   |
| `npm run build`                        | production build                          |
| `npx prettier --write src`             | format โค้ด (ต้องรันก่อน commit)          |
| `npm run db:types`                     | generate type ใหม่จาก schema บน Supabase  |

---

## 13. Deploy และการดูแลระบบ

- **Vercel** deploy อัตโนมัติเมื่อ merge เข้า `main` และทุก PR จะได้ preview URL (`kport-*-khanomthais-projects.vercel.app`)
- **Domain:** `kport.kulac.dev` ตั้ง CNAME ที่ Cloudflare แบบ DNS only
- **Environment variables** ต้องตั้งทั้งใน Production และ Preview:

| ตัวแปร                                 | อยู่ที่           | ใช้ทำอะไร                                         |
| -------------------------------------- | ----------------- | ------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | browser + server  | URL ของ Supabase                                  |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server  | public key (ข้อมูลมี RLS คุ้มครองอยู่)            |
| `SUPABASE_SECRET_KEY`                  | server เท่านั้น   | เขียน cache ราคา, ข้าม RLS                        |
| `FINNHUB_API_KEY`                      | server เท่านั้น   | ดึงราคาหุ้น                                       |
| `TWELVE_DATA_API_KEY`                  | server เท่านั้น   | ราคาย้อนหลังสำหรับกราฟในหน้าหุ้น                  |
| `CRON_SECRET`                          | server เท่านั้น   | อนุญาตให้ cron เรียก refresh                      |

- **Supabase Auth:** ต้องตั้ง Site URL เป็นโดเมน production และเพิ่ม Redirect URLs ของ production, preview (`https://kport-*-khanomthais-projects.vercel.app/**`) และ localhost รวมทั้งปิด **Secure email change** (บัญชีที่ใช้อีเมลแฝงรับอีเมลยืนยันฝั่งอีเมลเดิมไม่ได้)
- **เช็คว่าเว็บยังทำงาน:** `curl https://kport.kulac.dev/api/health` ค่า `commit` ต้องตรงกับ commit ล่าสุดบน `main`
- **แก้ schema:** สร้าง migration ใหม่ใน `supabase/migrations/` แล้ว push ผ่าน Session pooler (host ตรงของ Supabase ใช้ได้แค่ IPv6 และ Supabase CLI 3.x จะ push ไปที่ local stack ถ้าไม่ใส่ `--remote`):
  ```zsh
  read -s "PW?DB password: "; echo   # รหัสผ่านจะไม่ค้างใน shell history
  URL="postgresql://postgres.gdciudjmuaymgwjzdhoc:${PW}@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
  npx supabase db push --remote="$URL" --dry-run   # ต้องเห็นเฉพาะไฟล์ใหม่
  npx supabase db push --remote="$URL"; unset PW URL
  ```
  จากนั้นอัปเดต `src/types/database.ts` ด้วย `npm run db:types` (ต้อง `npx supabase login` ก่อน ไม่อย่างนั้นไฟล์จะถูกเขียนทับจนว่าง)
  ห้ามรัน migration ผ่าน Supabase MCP `apply_migration` เพราะจะบันทึกเลขเวอร์ชันเป็นเวลาที่รัน ไม่ตรงกับชื่อไฟล์ แล้ว `db push` ครั้งต่อไปจะ error (ถ้าเกิดขึ้นแล้ว ให้แก้ด้วย `npx supabase migration repair --status reverted|applied <versions> --remote="$URL"`)
  ถ้าโค้ดใน PR ใช้คอลัมน์หรือ function ใหม่ ต้อง `db push` **ก่อน** merge (preview และ production ใช้ฐานข้อมูลเดียวกัน) migration ต้องเป็นแบบเพิ่มอย่างเดียว เพื่อให้โค้ดเก่ายังทำงานได้ระหว่างนั้น
- **ออกเวอร์ชันใหม่:** เพิ่มหัวข้อใน `CHANGELOG.md` → merge → ติด tag `vX.Y.Z` บน `main` → สร้าง GitHub Release

**Workflow ของ repo:** ทำงานบน feature branch แยกต่อ step/งาน, ใช้ Conventional Commits, PR ต้องตั้ง base เป็น `main` เสมอ และให้เจ้าของ repo เป็นคน merge เอง

---

## 14. ข้อจำกัดที่รู้อยู่แล้วและงานต่อไป

**Shortcut ที่จดไว้ในโค้ด** (ค้นได้ด้วย `grep -rn "shortcut:" src`):

| ที่                                | ข้อจำกัด                                                                         | ควรแก้เมื่อ                     |
| ---------------------------------- | -------------------------------------------------------------------------------- | ------------------------------- |
| — | ตอนนี้ไม่มี (เรื่องบันทึกสองแท็บพร้อมกันและ total gain % แก้แล้วหลัง v0.3.0) | — |

**ข้อจำกัดที่ยอมรับไว้ (จาก code review 2026-12-19):**

- **ลำดับภายในวันคือลำดับที่บันทึก ไม่ใช่เวลาจริง:** ถ้าบันทึก BUY ย้อนหลังหลัง SELL ของวันเดียวกัน ระบบจะถือว่า BUY เกิดทีหลัง ทางแก้คือลบแล้วบันทึกใหม่ตามลำดับ
- **รู้ได้ว่า username มีอยู่จริงหรือไม่:** login ด้วย username ที่ไม่มีอยู่ตอบเร็วกว่า (ไม่ได้ตรวจรหัสผ่าน) แต่หน้า sign up ก็บอกอยู่แล้วว่า "That username is taken" ซึ่งเลี่ยงไม่ได้สำหรับระบบ username การทำให้เวลาตอบเท่ากันจึงไม่ได้ช่วยอะไร rate limit ต่อ IP จำกัดการไล่เดาไว้แทน
- **Rate limit นับต่อ IP:** ผู้ใช้หลายคนหลัง NAT เดียวกัน (เช่น Wi-Fi มหาวิทยาลัย) ใช้โควตาร่วมกัน
- **Total gain % ไม่ใช่ money-weighted return:** หารด้วยเงินที่ลงไปทั้งหมด ถ้าขายแล้วเอาเงินเดิมกลับมาซื้อใหม่ เงินก้อนเดียวกันถูกนับสองครั้ง % จึงต่ำกว่าความจริง (แต่ไม่เคยสูงเกินจริงเหมือนวิธีเดิม) ค่าที่แม่นจริงคือ XIRR/TWR ซึ่งอยู่ใน roadmap
- **Position ส่งค่าออกจาก engine เป็น `number`:** `computePositions` → `computeHoldings` แปลงกลับเป็น Decimal อีกครั้ง ความแม่นยำที่หายไปน้อยกว่า 1e-15 ของค่า (ไม่มีผลต่อตัวเลขที่แสดง) จึงเก็บ `Position` เป็น `number` ไว้เป็น type ของ public API

**ทดสอบบน production แล้ว (v0.2.0, ผ่าน headless Chrome ด้วย user ทดสอบ):** สมัคร (รวม validation), login/ใส่รหัสผิด, สร้างพอร์ตที่สอง, import CSV + Tickers และ import ซ้ำ (จับซ้ำได้), export ทั้ง 4 แบบ, ค้นหา, หน้าหุ้นและกราฟทุกช่วง, จอ 390px (ไม่ล้นจอ) และ dark mode

**ยังไม่ได้ทดสอบ:** เปิดไฟล์ export ใน Excel จริง, จอ 360px บนเครื่องจริง และ "use cache" บน Vercel ที่อาจแยกแคชตาม instance (เรียก API มากกว่าที่ประเมินไว้)

**งานต่อไปที่เสนอไว้:**

1. เก็บ snapshot มูลค่าพอร์ตรายวันผ่าน cron เพื่อทำกราฟมูลค่าย้อนหลัง
2. เพิ่ม Playwright e2e

**Roadmap ระยะยาว:** เงินปันผล (หักภาษี ณ ที่จ่ายสหรัฐฯ 15%), stock split, XIRR/TWR และเทียบผลตอบแทนกับ S&P 500

---

## 15. ประวัติการพัฒนา

| Step | งาน                                             | PR              |
| ---- | ------------------------------------------------ | --------------- |
| 1    | สร้าง GitHub repo และ issues                     | —               |
| 2    | Scaffold Next.js                                 | #12             |
| 3    | GitHub Actions CI                                | #13             |
| 4    | Calculation engine + golden test                 | #14             |
| 5    | Supabase schema, RLS, Auth                       | #15             |
| 6    | Transactions CRUD                                | #16             |
| 7    | CSV import                                       | #17             |
| 8    | ราคาหุ้นและค่าเงิน                               | #18             |
| 9    | Dashboard และ holdings                           | #19             |
| 10   | Export (xlsx, csv, json backup)                  | #20             |
| 11   | Deploy (cron, security headers, health)          | #21 (รวมเข้า `main`), #22 |
| 12   | README, CHANGELOG, ออก v0.1.0                    | #23             |
| 13   | สมัคร/login ด้วย username + password              | #25             |
| 14   | หลายพอร์ต                                        | #26             |
| 15   | ค้นหาหุ้น + หน้าหุ้น `/quote/[symbol]`             | #27             |
| 16   | กราฟราคาย้อนหลัง (Twelve Data)                    | #28             |
| 17   | ทดสอบบน production, screenshot, ออก v0.2.0         | #29             |
| 18   | แก้ตาม code review ทั้ง repo, ออก v0.3.0             | #31, #32        |

PR #13–#20 เคยตั้ง base เป็น branch ของ step ก่อนหน้า งานจึงไป merge อยู่ที่ branch นั้นแทน `main` ปัญหานี้แก้แล้วใน PR #21 ที่ merge ทั้งหมดเข้า `main` ตั้งแต่นั้นมา PR ทุกตัวตั้ง base เป็น `main`
