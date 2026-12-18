# KPort: แผนโปรเจกต์ฉบับละเอียด

> เว็บติดตามพอร์ตหุ้นและ ETF สหรัฐฯ ส่วนตัว ดูมูลค่าเป็นเงินบาท ยึดประวัติการซื้อขายเป็นแหล่งข้อมูลหลัก และ export ได้
> เจ้าของ: Kulachart · Domain: `kport.kulac.dev` · Repo: `kport`
> ใช้คู่กับไฟล์ **KPort-Claude-Code-Prompts.md** (prompt สำหรับสั่ง Claude Code ทีละขั้น)

---

## สารบัญ
1. [เป้าหมายและขอบเขต](#1-เป้าหมายและขอบเขต)
2. [นิยาม MVP](#2-นิยาม-mvp)
3. [สถาปัตยกรรมภาพรวม](#3-สถาปัตยกรรมภาพรวม)
4. [Tech stack แบบละเอียด](#4-tech-stack-แบบละเอียด)
5. [โครงสร้างโฟลเดอร์](#5-โครงสร้างโฟลเดอร์)
6. [Data model](#6-data-model)
7. [Logic การคำนวณ](#7-logic-การคำนวณ)
8. [Environment variables](#8-environment-variables)
9. [ขั้นตอนการทำ Step 0–12](#9-ขั้นตอนการทำ-step-012)
10. [Testing strategy](#10-testing-strategy)
11. [Git workflow](#11-git-workflow)
12. [Security และ privacy](#12-security-และ-privacy)
13. [ค่าใช้จ่ายและข้อจำกัดของ free tier](#13-ค่าใช้จ่ายและข้อจำกัดของ-free-tier)
14. [ความเสี่ยงและวิธีรับมือ](#14-ความเสี่ยงและวิธีรับมือ)
15. [Roadmap หลัง MVP](#15-roadmap-หลัง-mvp)
16. [Glossary](#16-glossary)

---

## 1. เป้าหมายและขอบเขต

**ปัญหาของ Google Sheet ปัจจุบัน**
- เพิ่มรายการต้องกรอกหลายคอลัมน์ และระวังสูตรพัง
- ดูบนมือถือไม่สะดวก
- ขยายต่อยาก เช่น อยากเพิ่ม dividend หรือหลายพอร์ต

**สิ่งที่ KPort ต้องทำได้**
- บันทึก BUY/SELL ผ่านฟอร์มที่ตรวจข้อมูลให้
- คำนวณ holdings, ต้นทุน และกำไรจากประวัติการซื้อขายอัตโนมัติ
- แสดงผลเป็นเงินบาท แยกให้เห็นว่ากำไรมาจากราคาหุ้นหรือค่าเงิน
- ดึงราคาหุ้นและค่าเงินอัตโนมัติ
- Export เป็น Excel, CSV, JSON
- เป็นผลงานที่ใส่ใน resume ได้: โค้ดสะอาด มีเทสต์ มี CI และ README ดี

**นอกขอบเขตของ MVP** (ไว้เฟสหลัง)
- Dividend, stock split
- หลายพอร์ต
- กราฟมูลค่าพอร์ตย้อนหลัง
- XIRR / TWR
- Alert แจ้งเตือน

---

## 2. นิยาม MVP

MVP ถือว่าเสร็จเมื่อทำครบทุกข้อนี้:

- [ ] Login ได้ และข้อมูลแต่ละคนแยกกันด้วย Row Level Security
- [ ] เพิ่ม แก้ ลบรายการ BUY/SELL ได้ และขายเกินจำนวนที่ถือไม่ได้
- [ ] Import ประวัติ 33 รายการจาก Google Sheet ได้ครบ และ import ซ้ำแล้วไม่เกิดรายการซ้ำ
- [ ] Dashboard แสดง market value, cost basis, unrealized/realized, today และกำไรแยกตามราคาหุ้นกับ FX
- [ ] Holdings table, allocation ตาม sector/type และกราฟเงินลงทุนรายเดือน
- [ ] ราคาหุ้นอัปเดตจาก API ได้ และแก้ราคาเองได้
- [ ] Export .xlsx / .csv / .json ได้
- [ ] Golden test จากข้อมูลจริงผ่าน และ CI เขียว
- [ ] ใช้งานจริงได้ที่ `https://kport.kulac.dev`
- [ ] มี README และ release `v0.1.0`

---

## 3. สถาปัตยกรรมภาพรวม

```mermaid
flowchart LR
  U[ผู้ใช้<br/>Browser / มือถือ] -->|HTTPS| N[Next.js on Vercel<br/>Server Components + Server Actions]
  N -->|@supabase/ssr<br/>ส่ง session ของผู้ใช้| DB[(Supabase Postgres<br/>+ Auth + RLS)]
  N -->|server-only API key| F[Finnhub API<br/>ราคาหุ้น]
  N --> FX[Frankfurter API<br/>USD→THB]
  C[Vercel Cron<br/>วันละครั้ง] -->|CRON_SECRET| N
  N -->|cache ราคา| DB
```

**ข้อมูลไหลอย่างไร (ตอนเปิดหน้า Dashboard)**
1. ผู้ใช้เปิด `/dashboard` → middleware ตรวจว่า login แล้ว
2. Server Component ดึง transactions, securities, quotes และ fx จาก Supabase โดย RLS กรองให้เหลือเฉพาะข้อมูลของคนนั้น
3. ส่งข้อมูลเข้า **calculation engine** ซึ่งเป็น pure functions ได้ holdings กับ summary
4. Render เป็น HTML ส่งกลับไป ข้อมูลส่วนตัวจึงคำนวณที่ server ไม่ต้องส่งข้อมูลดิบทั้งหมดไปให้ browser

**หลักออกแบบ 3 ข้อ**
1. **Single source of truth:** ประวัติการซื้อขายคือความจริงเพียงแหล่งเดียว ค่าอื่นทั้งหมดคำนวณจากประวัตินี้
2. **Pure calculation core:** ตรรกะการเงินแยกจาก UI และ database จึงเทสต์ได้ 100%
3. **Secrets on the server:** API key ไม่เคยถูกส่งไปที่ browser

---

## 4. Tech stack แบบละเอียด

### 4.1 สรุปทั้ง stack
| ชั้น | เทคโนโลยี | หน้าที่ |
|---|---|---|
| Language | **TypeScript** (strict) | ภาษาหลักทั้ง frontend และ backend |
| Framework | **Next.js** (App Router) | หน้าเว็บ, server rendering, API routes, Server Actions |
| Styling | **Tailwind CSS** | จัดหน้าตาด้วย utility classes |
| UI components | **shadcn/ui** (ไม่บังคับ) | ปุ่ม, dialog, table แบบ copy มาแก้เองได้ |
| Charts | **Recharts** | กราฟแท่ง, allocation |
| Validation | **Zod** | ตรวจ input ทั้งฝั่ง client และ server |
| Money math | **decimal.js** | คำนวณเลขทศนิยมแบบไม่มี rounding error |
| Database | **Supabase Postgres** | เก็บข้อมูล |
| Auth | **Supabase Auth** | Login ด้วย Google หรือ magic link |
| Security | **Row Level Security (RLS)** | กันไม่ให้ผู้ใช้เห็นข้อมูลของคนอื่น |
| DB tooling | **Supabase CLI** | migrations, generate types, รัน DB ในเครื่อง |
| Stock prices | **Finnhub API** | ราคาปัจจุบันและราคาปิดวันก่อน |
| FX | **Frankfurter API** | USD→THB (อัตราอ้างอิงจาก ECB) |
| CSV parsing | **PapaParse** | อ่านไฟล์ CSV ตอน import |
| Excel export | **SheetJS (xlsx)** | สร้างไฟล์ .xlsx |
| Testing | **Vitest** | unit test และ golden test |
| Lint/format | **ESLint + Prettier** | คุมคุณภาพและหน้าตาของโค้ด |
| CI | **GitHub Actions** | รัน lint, type-check, test, build ทุก PR |
| Hosting | **Vercel** | deploy, preview URL ของทุก PR, cron |
| DNS | DNS ของ kulac.dev | CNAME `kport` → Vercel |

### 4.2 รายละเอียดแต่ละตัว: ทำไมเลือก และมีทางเลือกอื่นอะไร

#### TypeScript (strict mode)
- **คืออะไร:** JavaScript ที่มีระบบ type คอยจับ bug ตั้งแต่ตอนเขียน
- **ทำไมเลือก:** ข้อมูลการเงินมี field เยอะ เช่น `priceUsd` กับ `usdThb` ถ้าสลับกันโดยไม่มี type ช่วยจะหาบั๊กยาก
- **ตั้งค่าที่แนะนำ:** `strict: true` และ `noUncheckedIndexedAccess: true` (ตัวหลังบังคับให้เช็กว่า `array[i]` อาจเป็น `undefined`)

#### Next.js (App Router)
- **คืออะไร:** React framework ที่รวม frontend และ backend ไว้ในโปรเจกต์เดียว
- **แนวคิดที่ต้องรู้:**
  - **Server Components:** component ที่รันบน server ดึงข้อมูลจาก DB ได้ตรงๆ และไม่ส่ง JavaScript ไป browser
  - **Client Components:** (`"use client"`) ใช้กับส่วนที่ต้องโต้ตอบ เช่น ฟอร์ม, dialog, กราฟ
  - **Server Actions:** function ฝั่ง server ที่ฟอร์มเรียกได้โดยตรง ไม่ต้องเขียน REST API เอง เหมาะกับงานเพิ่ม แก้ ลบรายการ
  - **Route Handlers:** (`app/api/.../route.ts`) API endpoint ปกติ ใช้กับ cron และปุ่ม refresh ราคา
  - **Middleware:** ตรวจ session ก่อนเข้าหน้าที่ต้อง login
- **ทางเลือกอื่น:** Vite + React + Express/FastAPI แยก backend ยืดหยุ่นกว่า แต่ต้อง deploy สองที่และเขียน API เองทั้งหมด
- **ถ้าเฟส 3 อยากใช้ Python วิเคราะห์ข้อมูล:** เพิ่ม FastAPI เป็น service แยกทีหลังได้

#### Tailwind CSS + shadcn/ui
- **Tailwind:** เขียน style ด้วย class เช่น `text-green-600 font-semibold` ทำ responsive และ dark mode ง่าย
- **shadcn/ui:** ไม่ใช่ library ที่ติดตั้งแบบ dependency แต่เป็นการ copy โค้ด component เข้าโปรเจกต์ (สร้างบน Radix UI) แก้ได้ทุกบรรทัด และ accessible ตั้งแต่แรก
- **ฟอนต์:** IBM Plex Sans (ผ่าน `next/font`) UI เป็นภาษาอังกฤษล้วน ตัวเลขอ่านง่าย

#### Zod
- **คืออะไร:** library ประกาศ "รูปร่างข้อมูลที่ถูกต้อง" แล้วใช้ตรวจ input ได้
- **ทำไมสำคัญ:** ฟอร์มฝั่ง client ตรวจเพื่อ UX ที่ดี แต่ server ต้องตรวจซ้ำเสมอ เพราะคนสามารถส่ง request ตรงมาโดยข้ามฟอร์มได้ ใช้ schema เดียวกันได้ทั้งสองฝั่ง
- **ตัวอย่าง:** `quantity: z.number().positive()`, `type: z.enum(['BUY','SELL'])`

#### decimal.js
- **ปัญหาที่แก้:** ใน JavaScript `0.1 + 0.2 = 0.30000000000000004` หุ้นเศษ เช่น 0.0584993 × 521.89 × 32.48 ถ้าคำนวณสะสมหลายร้อยรายการ error จะโตขึ้นเรื่อยๆ
- **วิธีใช้:** คำนวณด้วย `Decimal` ภายใน engine แล้วค่อยแปลงเป็น number หรือ string ตอนแสดงผล
- **ทางเลือกอื่น:** `big.js` (เล็กกว่า) หรือเก็บเป็นจำนวนเต็มหน่วยย่อย (satang/cents) แต่หุ้นเศษ 7 ตำแหน่งทำแบบนั้นไม่สะดวก

#### Supabase (Postgres + Auth + RLS)
- **คืออะไร:** backend-as-a-service ที่ใช้ PostgreSQL จริง พร้อมระบบ login และ API
- **ทำไมเลือก:** ได้ SQL database จริง (ฝึก SQL ได้ ซึ่งเป็นทักษะสำคัญสาย Data) มี free tier และใช้คู่กับ Next.js ได้ดีผ่าน `@supabase/ssr`
- **Row Level Security:** เขียน policy ระดับ database เช่น `using (user_id = auth.uid())` ถึงโค้ดฝั่ง app จะพลาด database ก็ยังไม่คืนข้อมูลของคนอื่น
- **Supabase CLI:** เก็บ schema เป็นไฟล์ migration ใน git ทำให้สร้าง database ใหม่ได้ซ้ำทุกครั้ง และ generate TypeScript types จาก schema ได้
- **Region:** Singapore (ใกล้ไทยที่สุด)
- **ทางเลือกอื่น:** Firebase (NoSQL ทำ query เชิงตัวเลขยากกว่า), Neon + Auth.js, PlanetScale

#### Finnhub (ราคาหุ้น)
- **endpoint ที่ใช้:** `/quote?symbol=NVDA` ได้ `c` (ราคาปัจจุบัน) และ `pc` (ราคาปิดวันก่อน)
- **free tier:** จำกัดจำนวน request ต่อนาที จึงต้องมี cache และ throttle (ตรวจตัวเลขล่าสุดในเอกสารอีกครั้งก่อนเริ่ม)
- **ทางเลือกอื่น:**

| ทางเลือก | ข้อดี | ข้อเสีย |
|---|---|---|
| Twelve Data / Alpha Vantage / FMP | มีราคาย้อนหลัง | โควตาฟรีต่ำกว่า |
| Google Sheet `GOOGLEFINANCE` | ใช้ sheet เดิมได้ | ต้องตั้ง Google API / service account และต้องมี sheet คู่ไปตลอด |
| Yahoo Finance (unofficial) | ฟรีและครบ | ไม่มี API ทางการ พังได้ตลอด |

#### Frankfurter (ค่าเงิน)
- ฟรี ไม่ต้องใช้ key และมี THB
- เป็น **อัตราอ้างอิงรายวัน** ของ ECB (อัปเดตวันทำการละครั้ง) ไม่ใช่ real-time
- **ถ้าต้องการเรทที่ตรงกับธนาคารไทยมากขึ้น:** เฟสหลังเปลี่ยนเป็น **BOT API** ของธนาคารแห่งประเทศไทย (ต้องสมัครรับ key)
- **ข้อควรรู้:** ค่าเงินที่ใช้คำนวณต้นทุนคือเรทของ **วันที่ซื้อ** ที่ผู้ใช้กรอกเอง (เรทที่โบรกเกอร์ใช้จริง) ส่วน API ใช้เฉพาะเรทปัจจุบันสำหรับคำนวณมูลค่าพอร์ต

#### PapaParse และ SheetJS
- **PapaParse:** parse CSV ที่มี quote, comma ในชื่อ และ BOM ได้ถูกต้อง (เขียนเองมักพังกับกรณีขอบ)
- **SheetJS:** สร้าง .xlsx หลายแท็บที่มีตัวเลขจริง ไม่ใช่ข้อความ

#### Vitest
- test runner ที่เร็วและใช้ syntax แบบ Jest
- ใช้กับ calculation engine, Zod schemas, parser และ exporter
- **(ไม่บังคับ):** เพิ่ม Playwright ทำ end-to-end test ในเฟสหลัง

#### GitHub Actions + Vercel
- **GitHub Actions:** ทุก PR รัน `lint → typecheck → test → build`
- **Vercel:** เชื่อม repo แล้ว deploy อัตโนมัติ ทุก PR ได้ Preview URL และ merge เข้า `main` แล้วขึ้น production
- **Vercel Cron:** บน Hobby plan รันได้วันละครั้ง จึงใช้ cron ดึงราคาหลังตลาดปิด และมีปุ่ม "อัปเดตราคา" ที่มี cache 15 นาทีไว้ใช้ระหว่างวัน

### 4.3 Packages ที่จะติดตั้ง (โดยประมาณ)
```
dependencies:
  next react react-dom
  @supabase/supabase-js @supabase/ssr
  zod decimal.js
  recharts
  papaparse xlsx
  (shadcn/ui → radix-ui packages, class-variance-authority, clsx, tailwind-merge, lucide-react)
devDependencies:
  typescript @types/node @types/react @types/papaparse
  tailwindcss
  eslint eslint-config-next eslint-config-prettier
  prettier prettier-plugin-tailwindcss
  vitest @vitest/coverage-v8
  supabase (CLI)
```

---

## 5. โครงสร้างโฟลเดอร์

```
kport/
├─ CLAUDE.md                     # บริบทถาวรสำหรับ Claude Code
├─ README.md  LICENSE  CHANGELOG.md
├─ .env.example                  # รายชื่อตัวแปร (ค่าว่าง) ใส่ใน git
├─ .env.local                    # ค่าจริง ห้ามใส่ใน git
├─ .github/
│  ├─ workflows/ci.yml
│  └─ pull_request_template.md
├─ docs/                         # ไฟล์แผน (gitignore ไฟล์ที่มีข้อมูลจริง)
├─ supabase/
│  ├─ config.toml
│  └─ migrations/                # schema เป็น SQL ตามลำดับเวลา
├─ tests/
│  └─ fixtures/sheet-transactions.csv
└─ src/
   ├─ middleware.ts              # ตรวจ session
   ├─ app/
   │  ├─ layout.tsx  page.tsx    # landing
   │  ├─ (auth)/login/page.tsx
   │  ├─ auth/callback/route.ts
   │  ├─ dashboard/page.tsx
   │  ├─ transactions/page.tsx
   │  ├─ import/page.tsx
   │  └─ api/
   │     ├─ prices/refresh/route.ts
   │     └─ health/route.ts
   ├─ components/                # ui/, dashboard/, transactions/
   ├─ lib/
   │  ├─ calc/                   # ⭐ pure functions + *.test.ts
   │  ├─ data/                   # อ่านเขียน DB (server-only)
   │  ├─ supabase/               # server.ts, client.ts, admin.ts
   │  ├─ prices/                 # finnhub.ts, fx.ts, refresh.ts
   │  ├─ import/                 # parsers
   │  ├─ export/                 # xlsx, csv, json
   │  └─ format.ts               # format เงิน วันที่ เปอร์เซ็นต์
   └─ types/
      ├─ portfolio.ts            # domain types
      └─ database.ts             # generate จาก Supabase
```

---

## 6. Data model

```mermaid
erDiagram
  USERS ||--o{ PORTFOLIOS : owns
  USERS ||--o{ SECURITIES : defines
  PORTFOLIOS ||--o{ TRANSACTIONS : contains
  SECURITIES ||--o{ TRANSACTIONS : "symbol"
  QUOTES ||--o{ SECURITIES : "price of"
```

| ตาราง | คอลัมน์หลัก | หมายเหตุ |
|---|---|---|
| `portfolios` | id, user_id, name, base_currency, created_at | MVP มีพอร์ตเดียวคือ "MyPort" แต่ออกแบบเผื่อหลายพอร์ต |
| `securities` | (user_id, symbol) PK, name, asset_type, sector, exchange | แยกต่อ user เพื่อให้แต่ละคนตั้ง sector เองได้ |
| `transactions` | id, user_id, portfolio_id, trade_date, type, symbol, quantity `numeric(20,10)`, price_usd, fee_usd, usd_thb, note, import_hash, timestamps | มี constraint ค่าต้องมากกว่า 0 และ unique (user_id, import_hash) |
| `quotes` | symbol PK, price, prev_close, fetched_at | cache ใช้ร่วมกันทุก user และเขียนได้เฉพาะ server |
| `fx_rates` | pair PK, rate, fetched_at | เช่น `USDTHB` |
| `manual_prices` | user_id, symbol, price, prev_close, updated_at | ราคาที่ผู้ใช้แก้เอง มีลำดับความสำคัญสูงกว่า cache |

**กฎสำคัญ**
- **ไม่มีตาราง `holdings`:** holdings คำนวณใหม่จาก transactions ทุกครั้ง
- **ใช้ `numeric` แทน `float`:** ตัวเลขเงินและจำนวนหุ้นต้องแม่นยำ
- **`trade_date` เป็นชนิด `date`:** ไม่มีเวลา จึงไม่มีปัญหา timezone
- **ทุกตารางที่มี `user_id` เปิด RLS:** policy คือ `user_id = auth.uid()`

---

## 7. Logic การคำนวณ

### 7.1 Average cost (ไล่ตามวันที่ แยกทีละ symbol)
```
BUY:   shares  += q
       costUSD += q*p + fee
       costTHB += (q*p + fee) * fx_ณ_วันซื้อ

SELL:  f          = q / shares              # สัดส่วนที่ขายออก
       removedUSD = costUSD * f
       removedTHB = costTHB * f
       realizedUSD += (q*p − fee) − removedUSD
       realizedTHB += (q*p − fee) * fx_ณ_วันขาย − removedTHB
       shares −= q ; costUSD −= removedUSD ; costTHB −= removedTHB
```

**ตัวอย่าง:** ซื้อ 10 หุ้น @ $100 (fx 32) แล้วซื้ออีก 10 หุ้น @ $120 (fx 34) จากนั้นขาย 5 หุ้น @ $150 (fx 35)
- **ต้นทุนรวม:** $2,200 = ฿72,800 ถืออยู่ 20 หุ้น
- **ขาย 5 หุ้น = 25% ของที่ถือ:**
  - ต้นทุนส่วนที่ขายออก = $550 / ฿18,200
  - ได้เงิน $750 = ฿26,250
  - **Realized:** +$200 / +฿8,050
- **คงเหลือ:** 15 หุ้น ต้นทุน $1,650 / ฿54,600

### 7.2 ตัวเลขบน Dashboard
| ตัวเลข | สูตร |
|---|---|
| Market value (THB) | Σ shares × priceNow × fxNow |
| Cost basis (THB) | Σ costTHB |
| Unrealized (THB) | value − cost |
| กำไรจากราคาหุ้น | (valueUSD − costUSD) × fxNow |
| กำไรจากค่าเงิน | costUSD × fxNow − costTHB |
| Today | Σ shares × (priceNow − prevClose) × fxNow |
| Return THB % | unrealized / costTHB |
| Return USD % | (valueUSD − costUSD) / costUSD |
| Avg buy FX | Σ costTHB / Σ costUSD |
| เงินลงทุนรายเดือน | Σ BUY (THB) จัดกลุ่มตาม YYYY-MM |

กำไรจากราคาหุ้น + กำไรจากค่าเงิน = unrealized **พอดีเสมอ** ใช้เป็น property test ได้

### 7.3 ตัวเลขเฉลยจากข้อมูลจริง (golden test)
- 33 รายการ, 13 หุ้น
- **Cost basis:** $1,837.89 / ฿59,006.16
- **ที่ราคาวันที่ 18 Dec 2026 กับ fx 34.17:**
  - Value $1,885.79 / ฿64,437.32
  - Unrealized +฿5,431.16 (จากราคาหุ้น +฿1,636.75, จากค่าเงิน +฿3,794.40)
  - Today +฿3,425.28
  - Return 9.20% (THB) / 2.61% (USD)
- sheet แสดง ฿64,435 เพราะค่าเงินสดมีทศนิยมมากกว่า 34.17 ที่โชว์ ความต่างประมาณ 2 บาทนี้ถือว่าปกติ

---

## 8. Environment variables

| ตัวแปร | ใช้ที่ | ห้ามหลุดไป browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | ไม่เป็นไร (public) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server | ไม่เป็นไร (RLS คุ้มกันอยู่) |
| `SUPABASE_SERVICE_ROLE_KEY` | server เท่านั้น (เขียน quotes) | ⛔ ห้ามเด็ดขาด ข้าม RLS ได้ |
| `FINNHUB_API_KEY` | server เท่านั้น | ⛔ |
| `CRON_SECRET` | server เท่านั้น (ตรวจ cron) | ⛔ |

ตัวแปรที่ขึ้นต้นด้วย `NEXT_PUBLIC_` จะถูกฝังลงในโค้ดที่ส่งไป browser จึงห้ามตั้งชื่อ key ลับให้ขึ้นต้นแบบนี้

---

## 9. ขั้นตอนการทำ Step 0–12

> เวลาที่ระบุเป็นค่าประมาณ ถ้าทำวันละ 1–2 ชั่วโมงร่วมกับ Claude Code
> แต่ละ step ทำบน branch ของตัวเอง → เปิด PR → CI เขียว → merge

### Step 0: เตรียมเครื่องและบัญชี (30 นาที)
**ทำ**
- ติดตั้ง Node.js LTS, Git, GitHub CLI (`gh`), Supabase CLI, Docker Desktop (สำหรับรัน Supabase ในเครื่อง) และ Claude Code
- สมัครบัญชี GitHub, Supabase, Vercel และ Finnhub (เก็บ API key ไว้)

**เสร็จเมื่อ:** รัน `node -v`, `git -v`, `gh auth status`, `supabase -v` แล้วผ่านทุกตัว

### Step 1: GitHub repo + ระบบงาน (1 ชม.)
**ทำ**
- `git init`, `.gitignore`, MIT LICENSE, README เบื้องต้น
- `gh repo create kport --private`
- สร้าง milestone "MVP v0.1.0", labels และ issue หนึ่งอันต่อ step

**เสร็จเมื่อ:** repo มี milestone และ issue 11 อัน
**ได้เรียน:** Conventional Commits, feature branch, PR

### Step 2: Scaffold Next.js (1–2 ชม.)
**ทำ**
- `create-next-app` (TS, Tailwind, ESLint, App Router, `src/`, `@/*`)
- เปิด strict mode, ตั้ง Prettier และ Vitest, เพิ่ม npm scripts
- วางโครงโฟลเดอร์ตามข้อ 5
- ใส่ฟอนต์ไทย และ dark mode

**เสร็จเมื่อ:** `dev`, `lint`, `typecheck`, `test` ผ่านทั้งหมด
**ได้เรียน:** App Router, path alias, ความต่างระหว่าง server และ client component

### Step 3: CI (30 นาที)
**ทำ**
- `.github/workflows/ci.yml`: lint → typecheck → test → build
- PR template

**เสร็จเมื่อ:** PR ขึ้นเครื่องหมายเขียว ✓
**ได้เรียน:** CI คืออะไร และวิธีอ่าน log ตอนรันไม่ผ่าน

### Step 4: Calculation engine ⭐ (2–3 วัน)
**ทำ**
- Types: `Transaction`, `Security`, `Quote`, `Holding`, `PortfolioSummary`
- Functions: `computePositions`, `validateTransactions`, `computeHoldings`, `computeSummary`, `monthlyInvested`
- **เขียนเทสต์ก่อน (TDD):**
  - กรณีคำนวณด้วยมือ (ข้อ 7.1)
  - กรณีขายหมด, ขายเกิน, มี fee
  - property test ว่ากำไรจากราคาหุ้น + จาก FX = unrealized
  - golden test (ข้อ 7.3)

**เสร็จเมื่อ:** เทสต์ผ่านทั้งหมด และ coverage ของ `lib/calc` สูง (90% ขึ้นไป)
**ได้เรียน:** TDD, pure function, ปัญหา floating point

### Step 5: Supabase: schema, RLS, Auth (1–2 วัน)
**ทำด้วยมือ**
- สร้างโปรเจกต์ (Singapore), copy URL และ keys ใส่ `.env.local`
- เปิด Google provider หรือ email magic link

**ทำด้วยโค้ด**
- `supabase init` และ link โปรเจกต์
- migration สร้างตารางตามข้อ 6 และ RLS policies
- generate types
- `@supabase/ssr` clients, middleware, หน้า `/login`, auth callback
- สร้างพอร์ต "MyPort" ให้อัตโนมัติเมื่อ login ครั้งแรก
- เทสต์ว่า user B อ่านข้อมูลของ user A ไม่ได้

**เสร็จเมื่อ:** login และ logout ได้ และการทดสอบ RLS ผ่าน
**ได้เรียน:** RLS, migration, session cookie

### Step 6: Transactions CRUD (2 วัน)
**ทำ**
- Data layer (`lib/data`), Zod schemas และ Server Actions
- **Validation:** ตรวจทั้ง ledger ซ้ำทุกครั้ง เพื่อกันกรณีแก้ BUY เก่าแล้วทำให้ SELL ทีหลังผิด
- หน้า `/transactions`: ตาราง, ค้นหา, filter, มุมมองมือถือ
- **ฟอร์ม:**
  - กรอก quantity หรือ amount แล้วคำนวณอีกช่องให้
  - autocomplete symbol
  - เพิ่ม security ใหม่ได้จากในฟอร์ม
  - แสดงจำนวนหุ้นที่ถืออยู่ตอนขาย
- ลบแบบมีขั้นยืนยัน

**เสร็จเมื่อ:** เพิ่ม แก้ ลบได้ และขายเกินไม่ได้
**ได้เรียน:** Server Actions, revalidation, form UX

### Step 7: Import จาก Google Sheet (1 วัน)
**ทำ**
- รองรับไฟล์ 3 แบบ: CSV ของแท็บ Transactions, CSV ของแท็บ Tickers และ CSV ของ KPort เอง
- parse ด้วย PapaParse และแปลง `$`, `฿` กับ comma ออกจากตัวเลข
- Preview แต่ละแถวว่าเป็น new / duplicate / error พร้อมเหตุผล
- ตรวจซ้ำด้วย `import_hash`

**เสร็จเมื่อ:** import ได้ครบ 33 รายการ, import ซ้ำได้ 0 รายการใหม่ และ Holdings ตรงกับ sheet
**ได้เรียน:** idempotency (ทำซ้ำได้ผลเท่าเดิม), การทำความสะอาดข้อมูล

### Step 8: ราคาหุ้นและค่าเงิน (1–2 วัน)
**ทำ**
- `finnhub.ts`, `fx.ts`, `refresh.ts` (cache 15 นาที + throttle)
- `POST /api/prices/refresh` ใช้ได้เมื่อ login แล้ว หรือส่ง `CRON_SECRET` มา
- ลำดับการเลือกราคา: ราคาที่แก้เอง → cache → avg cost (และติดป้าย "ยังไม่มีราคา")
- ปุ่ม "อัปเดตราคา", ป้ายบอกเวลาอัปเดตล่าสุด, dialog แก้ราคาเอง
- เทสต์โดย mock `fetch`

**เสร็จเมื่อ:** กดแล้วราคาและ FX อัปเดตจริง โดยไม่มี key หลุดไปฝั่ง client
**ได้เรียน:** caching, rate limit, server-only secrets

### Step 9: Dashboard และ Holdings UI (2–3 วัน)
**ทำ**
- Hero และ KPI cards
- แถบ allocation และกล่อง "กำไรมาจากไหน"
- สัดส่วนตาม sector/type, best/worst performers, biggest moves
- Holdings table (sort ได้, มีแถวรวม)
- กราฟเงินลงทุนรายเดือน และ empty state
- responsive ถึงจอ 360px, dark mode, accessibility

**เสร็จเมื่อ:** ตัวเลขตรงกับข้อ 7.3 เมื่อใส่ราคาเดียวกัน
**ได้เรียน:** data visualization, การออกแบบ dashboard

### Step 10: Export (1 วัน)
**ทำ**
- .xlsx 3 แท็บ: Summary / Holdings / Transactions
- .csv แบบ UTF-8 with BOM
- .json backup พร้อมทาง import กลับ
- round-trip test (export แล้ว import กลับต้องได้ข้อมูลเดิม)

**เสร็จเมื่อ:** เปิดใน Excel และ Google Sheets แล้วภาษาไทยไม่เพี้ยน และ import กลับได้
**ได้เรียน:** file formats, BOM, round-trip testing

### Step 11: Deploy (ครึ่งวัน)
**ทำ**
- เชื่อม Vercel กับ repo และตั้ง env vars
- `vercel.json` ตั้ง cron วันละครั้งหลังตลาดสหรัฐฯ ปิด
- ตั้ง Site URL และ redirect URLs ใน Supabase Auth
- DNS: CNAME `kport` → Vercel แล้ว verify domain
- เพิ่ม security headers และ `/api/health`

**เสร็จเมื่อ:** เปิด `kport.kulac.dev` บนมือถือ login แล้วใช้งานได้ครบตาม smoke test
**ได้เรียน:** deployment, DNS, environment แยก production กับ preview

### Step 12: README + release (ครึ่งวัน)
**ทำ**
- README: pitch, live link, screenshots, diagram, คำอธิบายวิธีคำนวณ, วิธี setup, roadmap
- CHANGELOG
- scan หา secrets ใน git history
- tag `v0.1.0` และสร้าง GitHub Release

**เสร็จเมื่อ:** ปิด milestone ได้ แล้วใช้งานคู่กับ sheet 1–2 สัปดาห์เพื่อเทียบตัวเลข

### Timeline
| สัปดาห์ | Steps | ผลลัพธ์ |
|---|---|---|
| 1 | 0–4 | ตั้งโปรเจกต์เสร็จ, engine ผ่าน golden test |
| 2 | 5–7 | login, CRUD, import ข้อมูลจริงได้ |
| 3 | 8–9 | ราคาจริง + Dashboard |
| 4 | 10–12 | export, ใช้งานจริงบน domain, release v0.1.0 |

---

## 10. Testing strategy

| ระดับ | ทดสอบอะไร | เครื่องมือ |
|---|---|---|
| Unit | calc engine, Zod schemas, parsers, exporters, format helpers | Vitest |
| Golden | engine เทียบกับตัวเลขจาก sheet จริง | Vitest + fixture CSV |
| Property | กำไรจากราคาหุ้น + จาก FX = unrealized, ขายหมดแล้วต้นทุนเป็น 0 | Vitest |
| Round-trip | export → import → ได้ข้อมูลเดิม | Vitest |
| Security | RLS: user B อ่านข้อมูลของ A ไม่ได้ | script หรือ test กับ Supabase local |
| Manual / smoke | login, เพิ่มรายการ, import, ราคา, export, มือถือ | checklist ใน Step 11 |
| (เฟสหลัง) E2E | flow ทั้งหมดในเบราว์เซอร์จริง | Playwright |

**กติกา:** ถ้า golden test ไม่ผ่าน ห้ามแก้ตัวเลขเฉลยให้ตรงกับโค้ด ต้องไปหาสาเหตุในโค้ดเสมอ

---

## 11. Git workflow

```
main  ──●──────────●──────────●──── (production ผ่าน Vercel)
         \        /  \        /
          ●──●──●     ●──●──●
     feat/step-04-calc   feat/step-06-transactions
```
- **ชื่อ branch:** `feat/…`, `fix/…`, `chore/…`, `docs/…`
- **Commit message:** Conventional Commits เช่น `feat(calc): add average cost for SELL`
- **PR:** หนึ่ง PR ต่อหนึ่ง step, ใส่ `Closes #<issue>`, ต้องผ่าน CI ก่อน merge, ใช้ squash merge
- **Tag:** `v0.1.0` เมื่อจบ MVP, `v0.2.0` เมื่อจบเฟส 2

---

## 12. Security และ privacy

- **RLS ทุกตารางที่มีข้อมูลผู้ใช้:** ทดสอบจริงด้วยบัญชีที่สอง
- **Service role key และ API key อยู่ฝั่ง server เท่านั้น:** ไม่ใช้ prefix `NEXT_PUBLIC_`
- **ตรวจ input ด้วย Zod ฝั่ง server เสมอ**
- **`/api/prices/refresh` ต้องมีการยืนยันตัวตน:** login หรือ `CRON_SECRET`
- **Security headers:** `X-Frame-Options: DENY`, `Referrer-Policy`, `X-Content-Type-Options`
- **ข้อมูลพอร์ตจริงเป็นข้อมูลส่วนตัว:**
  - ไฟล์ fixture จากข้อมูลจริง ถ้าจะเปิด repo เป็น public ให้เปลี่ยนเป็นข้อมูลสมมติก่อน
  - `docs/KPort-Claude-Code-Prompts.md` ใส่ `.gitignore` ไว้
- **Scan หา secrets ก่อน release:** เช่น gitleaks หรือ GitHub secret scanning

---

## 13. ค่าใช้จ่ายและข้อจำกัดของ free tier

> ตรวจตัวเลขล่าสุดในหน้า pricing ของแต่ละเจ้าก่อนเริ่ม เพราะมีการเปลี่ยนบ่อย

| บริการ | Free tier ครอบคลุม MVP? | ข้อจำกัดที่ต้องรู้ |
|---|---|---|
| Vercel Hobby | ✅ | ใช้ส่วนตัวเท่านั้น (ห้ามใช้เชิงพาณิชย์), cron วันละครั้ง |
| Supabase Free | ✅ | พื้นที่ DB จำกัด, **โปรเจกต์ถูก pause ถ้าไม่มีการใช้งานราว 1 สัปดาห์** (กด restore ได้) |
| Finnhub Free | ✅ | จำกัด request ต่อนาที จึงต้องมี cache |
| Frankfurter | ✅ | อัปเดตวันละครั้ง (เฉพาะวันทำการ) |
| GitHub | ✅ | Actions มีนาทีฟรีเพียงพอ |
| Domain | ใช้ kulac.dev ที่มีอยู่แล้ว | – |

**รวม: ฿0 ต่อเดือน**

---

## 14. ความเสี่ยงและวิธีรับมือ

| ความเสี่ยง | ผลกระทบ | วิธีรับมือ |
|---|---|---|
| ตัวเลขคำนวณผิด | ตัดสินใจลงทุนผิด | golden test + property test + ใช้คู่กับ sheet 1–2 สัปดาห์ |
| Finnhub ล่มหรือเปลี่ยนเงื่อนไข | ไม่มีราคา | แก้ราคาเองได้ และเขียน provider เป็น interface เพื่อเปลี่ยนเจ้าได้ |
| Supabase ถูก pause | เข้าเว็บไม่ได้ชั่วคราว | cron วันละครั้งช่วยให้มี activity + export backup เป็นระยะ |
| Floating point error | เศษสตางค์เพี้ยนสะสม | decimal.js และใช้ `numeric` ใน DB |
| ข้อมูลส่วนตัวหลุด | privacy | RLS, server-only keys, ไม่ commit ข้อมูลจริง |
| scope บวม | ไม่เสร็จสักที | ยึดนิยาม MVP ในข้อ 2 ฟีเจอร์อื่นจดไว้ในเฟส 2 |
| วันที่ข้าม timezone | รายการไปอยู่ผิดเดือน | เก็บเป็น `date` และไม่แปลงผ่าน UTC |

---

## 15. Roadmap หลัง MVP

**เฟส 2: Feature parity กับ Google Finance**
- Dividend และหักภาษี ณ ที่จ่าย (คนไทยถือหุ้นสหรัฐฯ โดยทั่วไปโดนหัก 15% ตามอนุสัญญาภาษี)
- Stock split (ปรับจำนวนหุ้นและ avg cost)
- หลายพอร์ต + มุมมองรวมทุกพอร์ต
- หน้ารายละเอียดหุ้น: กราฟราคาพร้อมจุดที่ซื้อ, 52-week range
- กราฟมูลค่าพอร์ตย้อนหลัง (ต้องเก็บราคาปิดรายวัน)
- PWA ติดตั้งลงมือถือได้

**เฟส 3: Analytics (ต่อยอดสาย Data Science)**
- **ผลตอบแทน:** XIRR (money-weighted) และ TWR (time-weighted)
- **เทียบ benchmark:** "ถ้าเอาเงินก้อนเดียวกันไปซื้อ IVV ในวันเดียวกัน จะได้เท่าไร"
- **ความเสี่ยง:** volatility, max drawdown, correlation matrix, concentration risk
- **Rebalancing:** ตั้ง target allocation แล้วให้ระบบแนะนำว่าควรซื้อเพิ่มตัวไหน
- **บริการวิเคราะห์แยก:** อาจแยกเป็น FastAPI + pandas (โชว์ทักษะ Python)

---

## 16. Glossary

| คำ | ความหมาย |
|---|---|
| Transaction / Ledger | รายการซื้อขายแต่ละครั้ง / สมุดบันทึกรายการทั้งหมด |
| Holding | หุ้นที่ถืออยู่ตอนนี้ (คำนวณจาก ledger) |
| Average cost | ต้นทุนเฉลี่ยต่อหุ้น = ต้นทุนรวม ÷ จำนวนหุ้น |
| Cost basis | เงินต้นที่ยังลงทุนอยู่ในหุ้นที่ถือ |
| Unrealized gain | กำไรบนกระดาษของหุ้นที่ยังไม่ขาย |
| Realized gain | กำไรที่เกิดขึ้นจริงจากการขาย |
| FX / USD/THB | อัตราแลกเปลี่ยน ดอลลาร์ต่อบาท |
| Prev close | ราคาปิดของวันทำการก่อนหน้า ใช้คำนวณการเปลี่ยนแปลงวันนี้ |
| Weight | สัดส่วนมูลค่าหุ้นตัวนั้นเทียบกับทั้งพอร์ต |
| RLS | Row Level Security กฎระดับ database ว่าใครเห็นแถวไหนได้ |
| Migration | ไฟล์ SQL ที่บันทึกการเปลี่ยน schema ตามลำดับ |
| Server Action | function ฝั่ง server ที่ฟอร์ม Next.js เรียกได้ตรงๆ |
| Golden test | เทสต์ที่ใช้ผลลัพธ์จากระบบที่เชื่อถือได้ (sheet) เป็นเฉลย |
| Idempotent | ทำซ้ำกี่ครั้งก็ได้ผลเหมือนทำครั้งเดียว (เช่น import ซ้ำไม่เกิดรายการซ้ำ) |
| XIRR / TWR | วิธีวัดผลตอบแทนเมื่อมีการทยอยลงเงิน (เฟส 3) |
