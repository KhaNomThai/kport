# KPort v0.2.0 — แผนงาน

> สถานะ: **แผน** (ร่าง 2026-12-18) · ต่อจาก [v0.1.0](../CHANGELOG.md) · ภาพรวมระบบปัจจุบันอยู่ที่ [OVERVIEW.md](./OVERVIEW.md)

## เป้าหมาย

จาก "ตัวแทน Google Sheet ของคนคนเดียว" ไปเป็น **แอปที่ใครก็สมัครใช้ได้ มีหลายพอร์ต และเปิดดูข้อมูลหุ้นได้คล้าย Google Finance**

| ธีม               | ผู้ใช้ได้อะไร                                                           |
| ----------------- | ----------------------------------------------------------------------- |
| บัญชีผู้ใช้       | สมัครเองด้วย username + password ผูกอีเมลทีหลังได้                       |
| หลายพอร์ต         | แยกพอร์ตได้ (เช่น "ลงทุนระยะยาว", "เก็งกำไร") ดูภาพรวมทุกพอร์ตในหน้าเดียว |
| ข้อมูลตลาด        | ค้นหาหุ้น US เปิดหน้าหุ้นดูราคา สถิติ ข่าว และกดเพิ่มลงพอร์ตได้เลย       |
| กราฟราคา          | กราฟราคาย้อนหลังในหน้าหุ้น (1D ถึง 5Y)                                  |

## ทำไมเป็น v0.2.0

โปรเจกต์ใช้ [Semantic Versioning](https://semver.org/) ช่วง `0.x` ยังถือว่า API/พฤติกรรมเปลี่ยนได้ จึง **bump เลข minor** (`0.1.0 → 0.2.0`) เมื่อเพิ่มฟีเจอร์ชุดใหญ่ แม้จะมีการเปลี่ยนแบบไม่ย้อนหลัง (ตัด magic link ทิ้ง) ก็ไม่ต้องขึ้น `1.0.0`

- `0.2.x` = แก้บั๊กหลังปล่อย v0.2.0
- `1.0.0` = เก็บไว้ตอนที่ถือว่า "เสถียรพร้อมให้คนอื่นใช้จริง" เช่น มี e2e test, reset password, ledger แบบ atomic แล้ว

## ภาพรวม step

| Step | งาน                         | Branch                         | ต้องใช้ของใหม่                          | สถานะ         |
| ---- | --------------------------- | ------------------------------ | --------------------------------------- | ------------- |
| 13   | Username/password auth      | `feat/username-password-auth`  | —                                       | ✅ เสร็จ (#25) |
| 14   | หลายพอร์ต                   | `feat/multi-portfolio`         | migration                               | ✅ เสร็จ (#26) |
| 15   | ค้นหาหุ้น + หน้าหุ้น         | `feat/market-quote-page`       | —                                       | ✅ เสร็จ (#27) |
| 16   | กราฟราคาย้อนหลัง            | `feat/price-chart`             | Twelve Data API key                     | 🔄 PR รอ merge |
| 17   | ปล่อย v0.2.0                | `chore/release-v0.2.0`         | —                                       | ⬜             |

ลำดับนี้ตั้งใจ: step 15 มีปุ่ม "Add to portfolio" ซึ่งต้องรู้ก่อนว่าจะเพิ่มลงพอร์ตไหน จึงต้องทำ step 14 ก่อน ส่วน step 16 รอเลือกผู้ให้บริการข้อมูล เลยไว้ท้าย

---

## Step 13 — Username/password auth ✅

ทำแล้วใน PR #25 (สรุปไว้ให้ครบสำหรับ CHANGELOG)

- `/signup`, `/login` (username หรืออีเมล), `/account` (ผูก/เปลี่ยนอีเมล)
- ตาราง `profiles` + trigger, อีเมลแฝง `username@users.kport.kulac.dev`
- ตัด magic link ทิ้ง

**ค้างอยู่:** ปิด Secure email change ใน Supabase Dashboard และ (แนะนำ) ให้กรอกรหัสผ่านปัจจุบันก่อนผูก/เปลี่ยนอีเมล

---

## Step 14 — หลายพอร์ต ✅

ฐานข้อมูลรองรับอยู่แล้ว (`portfolios` + `transactions.portfolio_id`) แต่แอปยังอ่าน transaction ทั้งหมดรวมกันและเขียนลงพอร์ตแรกเสมอ (`defaultPortfolioId` ใน `src/lib/data/transactions.ts` มี `shortcut:` จดไว้)

**หน้าและ route**

| Route                              | ทำอะไร                                                                 |
| ---------------------------------- | ---------------------------------------------------------------------- |
| `/portfolios`                      | หน้าแรกหลัง login: การ์ดของแต่ละพอร์ต (มูลค่า, กำไร, today) + ยอดรวมทุกพอร์ต |
| `/portfolios/[id]`                 | Dashboard ของพอร์ตนั้น (ย้ายจาก `/dashboard`)                          |
| `/portfolios/[id]/transactions`    | รายการของพอร์ตนั้น                                                     |
| `/portfolios/[id]/import`          | import เข้าพอร์ตนั้น                                                    |
| `/dashboard`, `/transactions`, `/import` | redirect ไป `/portfolios` ลิงก์เก่าจะได้ไม่พัง (ทำใน `next.config.ts` ไม่ต้องอ่าน DB) |

**ฟีเจอร์**

- สร้าง / เปลี่ยนชื่อ / ลบพอร์ต (ลบต้องพิมพ์ชื่อพอร์ตยืนยัน เพราะ transaction จะถูกลบตาม `on delete cascade`)
- ตัวสลับพอร์ตบนแถบด้านบน
- Export ทีละพอร์ต (ปุ่ม Export อยู่ในหน้าพอร์ต); JSON backup import เข้าพอร์ตที่เปิดอยู่ ถ้าอยากย้ายข้อมูลทั้งบัญชีให้ export/import ทีละพอร์ต — export รวมทุกพอร์ตในไฟล์เดียวยังไม่ทำ (เพิ่มได้ทีหลังถ้าจำเป็น)

**Data / logic**

- `listTransactions(db, portfolioId)` และ `createTransaction` รับ `portfolioId` แทนการเดา
- การเช็ก "ขายเกินที่ถือ" ทำแยกต่อพอร์ต
- ยอดรวมทุกพอร์ต: รวม `computeSummary` ของแต่ละพอร์ต (calc engine เดิมไม่ต้องแก้ เพราะเป็น pure function ต่อ ledger)
- ตอนสมัครยังสร้าง `MyPort` ให้อัตโนมัติเหมือนเดิม

**Migration**

- `unique (user_id, import_hash)` → `unique (portfolio_id, import_hash)` ให้ import ไฟล์เดียวกันเข้าคนละพอร์ตได้

**Test:** รวมยอดหลายพอร์ต, oversell แยกพอร์ต, backup round-trip หลายพอร์ต, เพิ่มเคสใน `supabase/tests/rls_check.sql` ว่าเขียนลงพอร์ตของคนอื่นไม่ได้

**เสร็จเมื่อ:** สร้าง 2 พอร์ต ใส่รายการคนละชุด ตัวเลขแต่ละพอร์ตถูก ยอดรวมเท่ากับผลรวม และ export/restore ได้ครบ

---

## Step 15 — ค้นหาหุ้น + หน้าหุ้น ✅

> ทำจริงต่างจากแผนนิดเดียว: ไม่ได้สร้างตาราง `symbol_profiles` แต่ใช้ `"use cache"` ของ Next.js (อายุ 1 วันเท่าเดิม) จึงไม่ต้องมี migration ส่วน quote บนหน้าหุ้นและช่องค้นหาแคช 5 นาทีด้วย `"use cache"` แยกจากตาราง `quotes` ของ Dashboard

ใช้ Finnhub ฟรีที่มีอยู่แล้ว ไม่ต้องลง package

| Finnhub endpoint          | ใช้ทำ                                       |
| ------------------------- | ------------------------------------------- |
| `/search?q=`              | dropdown ค้นหา (กรองเหลือหุ้น/ETF ตลาด US) |
| `/quote`                  | ราคา, change, day high/low, prev close (มีแล้ว) |
| `/stock/profile2`         | ชื่อ, exchange, industry, market cap, logo  |
| `/stock/metric?metric=all`| 52-week high/low, P/E, dividend yield, beta |
| `/company-news`           | ข่าว 7 วันล่าสุด                            |

**หน้าและ UI**

- ช่องค้นหาบนแถบด้านบนทุกหน้า: debounce ~300 ms, แสดง symbol / ชื่อ / exchange / ราคา / % change เหมือน Google Finance
- `/quote/[symbol]`: ราคาใหญ่ + change สีเขียว/แดง, Key stats, About, News
- **Your position:** ถือเท่าไรในแต่ละพอร์ต, ต้นทุนเฉลี่ย, กำไร (คำนวณจาก ledger ที่มีอยู่)
- **Add to portfolio:** เลือกพอร์ต แล้วเปิดฟอร์มเพิ่มรายการที่เติม symbol, ชื่อ, exchange, sector ไว้แล้ว; เติมราคาให้เฉพาะเมื่อวันที่เป็นวันนี้
- ฟอร์มเพิ่มรายการเดิมก็ใช้ช่องค้นหาเดียวกันแทน `<datalist>`

**Cache (สำคัญ)** — โควต้าฟรี ~60 ครั้ง/นาที ใช้ร่วมกันทุก user และ cron

| ข้อมูล            | เก็บที่                           | อายุ cache |
| ----------------- | --------------------------------- | ---------- |
| quote             | ตาราง `quotes` เดิม               | 15 นาที (เดิม) |
| ผลค้นหา           | Next.js `fetch` cache ตาม query   | 1 วัน      |
| profile + metrics | ตารางใหม่ `symbol_profiles`       | 1 วัน      |
| news              | Next.js `fetch` cache             | 30 นาที    |

- dropdown ขอ quote แค่ 5 ผลแรก; ถ้าโดน 429 แสดงผลค้นหาโดยไม่มีราคา แทนที่จะ error
- เรียก Finnhub จาก server เท่านั้น (API key ไม่ออกไปถึง browser) และ route ค้นหาต้อง login

**Test:** parser ของแต่ละ endpoint (fixture JSON), การกรองตลาด US, เคส 429

**เสร็จเมื่อ:** พิมพ์ `nvda` เห็น NVDA พร้อมราคา, เปิดหน้า NVDA เห็น stats/ข่าว/position, กด Add แล้วรายการไปอยู่ในพอร์ตที่เลือก

---

## Step 16 — กราฟราคาย้อนหลัง

> **ตัดสินใจแล้ว: Twelve Data** (เช็กหน้า pricing เมื่อ 2026-12-18: free 8 credits/นาที, 800/วัน, `time_series` 1 credit ต่อครั้ง, ใช้ได้กับหุ้น/ETF US; แผน Basic ห้ามใช้เชิงพาณิชย์)
> ทำจริง: ยังไม่สร้างตาราง `daily_prices` ใช้ `"use cache"` แทนเหมือน Step 15 ช่วง 1M–5Y ตัดจาก series รายวัน 5 ปีชุดเดียว (แคช 6 ชม.) ส่วน 1D (5min, แคช 5 นาที) และ 5D (30min, แคช 30 นาที) ดึงแยก หน้าหุ้นหนึ่งหน้าจึงใช้แค่ 1 credit ต่อ symbol ต่อรอบแคช ตาราง `daily_prices` ค่อยทำตอนทำกราฟมูลค่าพอร์ตย้อนหลัง

Finnhub ย้ายข้อมูล candle ไปแบบเสียเงินแล้ว ต้องใช้ผู้ให้บริการเพิ่ม **(ต้องตัดสินใจก่อนเริ่ม)**

| ตัวเลือก     | โควต้าฟรี               | หมายเหตุ                                  |
| ------------ | ----------------------- | ----------------------------------------- |
| Twelve Data  | 800 ครั้ง/วัน, 8/นาที    | มี intraday สำหรับกราฟ 1D                |
| Tiingo       | ~1,000 ครั้ง/วัน (EOD)   | ราคาปิดรายวันย้อนหลังยาว ไม่มี 1D        |

- กราฟเส้นด้วย Recharts (มีอยู่แล้ว) ช่วง 1D / 5D / 1M / 6M / YTD / 1Y / 5Y
- cache ราคาปิดรายวันลงตารางใหม่ `daily_prices (symbol, date, close)` — ข้อมูลอดีตไม่เปลี่ยน ดึงครั้งเดียวพอ
- ผลพลอยได้: ใช้ `daily_prices` ทำ **กราฟมูลค่าพอร์ตย้อนหลัง** ได้ (งานต่อไปที่เคยเสนอไว้ใน OVERVIEW) — อาจแยกเป็น step ย่อยถ้าใหญ่เกิน

**ต้องทำเอง:** สมัคร API key ของเจ้าที่เลือก ใส่ใน `.env.local` และ Vercel; อัปเดต `.env.example`

---

## Step 17 — ปล่อย v0.2.0

- `package.json` → `0.2.0`
- `CHANGELOG.md`: ย้าย `[Unreleased]` เป็น `[0.2.0] - YYYY-MM-DD`
- อัปเดต README (ฟีเจอร์ + screenshot) และ OVERVIEW (route, data model, ข้อจำกัด, ประวัติ step)
- ทดสอบบน production: สมัคร, login มือถือ, หลายพอร์ต, ค้นหา, หน้าหุ้น, import/export
- tag `v0.2.0` + GitHub Release

---

## ไม่อยู่ใน v0.2.0

เงินปันผล, stock split, XIRR/TWR, watchlist, แจ้งเตือนราคา, หุ้นนอกตลาด US/หลายสกุลเงิน, reset password, captcha, Playwright e2e — เก็บไว้พิจารณาใน v0.3.0 ขึ้นไป

## ความเสี่ยง

| ความเสี่ยง                                   | รับมือ                                                    |
| -------------------------------------------- | --------------------------------------------------------- |
| โควต้า Finnhub หมดเมื่อ user เยอะ             | cache ตามตารางข้างบน, แสดงผลบางส่วนเมื่อโดน 429           |
| เปิดสมัครฟรีแล้วโดนสแปมสมัคร                  | ดู Auth logs; ถ้าเกิดจริงค่อยเพิ่ม captcha (Supabase รองรับ Turnstile) |
| ย้าย route `/dashboard` ทำลิงก์/bookmark พัง  | redirect route เก่าไปพอร์ตแรก                             |
| ข้อมูลฟรีไม่ real-time                        | แสดงเวลาที่อัปเดตราคาล่าสุดทุกที่ที่โชว์ราคา              |
