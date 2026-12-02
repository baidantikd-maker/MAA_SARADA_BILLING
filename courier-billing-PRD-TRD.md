# Courier Billing Application: PRD & TRD

**Product:** Credit-company bill entry and invoicing for a courier franchise (replacement/companion for the existing MLM Pro desktop software)
**Business:** Maa Sarada International (Desk to Desk Courier and Cargo Limited)
**Version:** 1.0 (v1 prototype built; roadmap below)
**Date:** 02 December 2026

---

# Part 1: Product Requirements Document (PRD)

## 1. Overview

The franchise bills credit (account) customers monthly. Today this is done in MLM Pro, a legacy Windows application with three menus: **Master** (party master, users), **Billing** (entry screen) and **Report** (GST report, billing report, billing month correction). Entry is manual and one consignment at a time.

The new application keeps the same mental model (party master, billing entry, report/bill) and adds:

1. Automatic invoice numbering per company per month.
2. Bulk entry by xlsx upload, with manual correction.
3. Simple company registration.
4. One-click bill download (PDF via print, and xlsx).

## 2. Problem statement

- Entering each CN by hand is slow and error-prone for companies with many consignments a month.
- Invoice numbers are assigned manually, which risks duplicates and gaps.
- Corrections are awkward (there is a separate "Billing Month Correction" report).
- Customers' consignment data often already exists in spreadsheets and is retyped.

## 3. Goals and non-goals

### Goals
| # | Goal | Measure |
|---|------|---------|
| G1 | Cut bill preparation time for a typical company-month | Under 5 minutes for 100+ CNs when an xlsx exists |
| G2 | Zero duplicate or skipped invoice numbers | 100% sequential, unique per month |
| G3 | Catch duplicate CNs before billing | Duplicate CNs flagged on import and on manual entry |
| G4 | Produce a presentable bill without extra tools | Print/PDF and xlsx from the same screen |

### Non-goals (v1)
- Booking/tracking of shipments, pickup, or delivery status.
- Payments, receipts, ledger, outstanding balances (the MLM Pro "Opening Balance" field is deferred).
- E-invoicing / IRN, e-way bill generation, GSTR filing.
- Multi-branch or multi-user roles (beyond a future login).

## 4. Users

| Persona | Description | Needs |
|---------|-------------|-------|
| Owner/operator | Runs the franchise, reviews and sends bills | Accurate totals, fast month-end billing, backups |
| Billing operator | Staff who enters or uploads CNs | Simple screens, easy corrections, keyboard-friendly entry |

## 5. Scope and features

### 5.1 Company (party) master
Register and maintain credit companies.

| Field | Required | Notes |
|-------|----------|-------|
| Code | No | Short identifier (MLM Pro "Customer Code") |
| Name | Yes | |
| Address | No | Printed on the bill |
| GST no. | No | Printed on the bill |
| Phone | No | |
| Fuel surcharge % | No (default 0) | Applied on freight |
| GST % | Yes (default 18) | |
| Tax type | Yes | CGST+SGST (intra-state) or IGST (inter-state) |

**Requirements**
- R1.1 Create, edit, delete companies.
- R1.2 Deleting a company deletes its entries, and the user must confirm.
- R1.3 (v2) Rate chart per company: weight slabs (0-250 g, 251-500 g, 501 g-1 kg, then per-kg bands for Surface/Black and others) by sector, as in MLM Pro's Customer Master.

### 5.2 Bill entry
Entries belong to a **company + billing month**, which together form one bill.

| Field | Required | Notes |
|-------|----------|-------|
| CN no. | Yes | Unique across the system; duplicate warning |
| Date | No | Booking date, shown as dd/mm/yyyy |
| Location | No | Destination |
| No. of pieces | No | Default 1 |
| Weight (kg) | No | |
| Type of cargo | No | Document / Parcel / Surface / Air |
| Amount | Yes | Freight for that CN |
| P.O.D | No | Proof of delivery flag |

**Requirements**
- R2.1 Add, edit, delete a single entry manually.
- R2.2 The billing month is chosen once at the top and is independent of the CN date, so a late entry can be billed in the correct month.
- R2.3 Warn on duplicate CN and let the user override.
- R2.4 The entry list shows a running subtotal.

### 5.3 xlsx upload
- R3.1 Accept .xlsx, .xls, .csv, read the first sheet.
- R3.2 Match columns by header name, case-insensitive, contains-match:

| Field | Header keywords |
|-------|-----------------|
| CN | cn, awb, docket, consign |
| Date | date |
| Location | location, destination, city, place |
| Amount | rate, amount, freight |
| Weight | weight, wt |
| Pieces | piece, pcs |
| Type | type, cargo |

- R3.3 Rows with missing CN or amount are skipped; rows with an existing CN are skipped; the user sees "added N, skipped M".
- R3.4 Dates accept Excel dates and dd/mm/yyyy or dd-mm-yyyy text.
- R3.5 Imported rows are immediately editable in the same list ("manual fix").

### 5.4 Invoice numbering
- R4.1 A number is generated automatically the first time an entry is saved for a company in a month.
- R4.2 Format: `PREFIX/YYMM/NNN`, for example `INV/2612/001`.
- R4.3 NNN is a running sequence per billing month across all companies, with no gaps in normal use.
- R4.4 The number never changes once issued, and it is stable under edits and re-downloads.
- R4.5 Prefix is configurable in settings.

### 5.5 Bill output
- R5.1 Bill shows: company details, invoice number, billing month, itemised CN table, freight, fuel, GST (CGST+SGST or IGST), grand total.
- R5.2 Print / Save as PDF, using a print stylesheet that hides the UI.
- R5.3 Download as xlsx with the same content.

### 5.6 Data safety
- R6.1 Download and restore a full JSON backup.
- R6.2 (v2) Server-side storage so data survives browser clears and works from multiple computers.

## 6. Key user flows

**Month-end bill from a spreadsheet**
1. Companies tab: confirm the company exists, or register it.
2. Bill entry: select company and billing month.
3. Upload xlsx. Read the "added/skipped" message.
4. Scan the entries list, edit any wrong row.
5. Bill / download tab: check totals, then Print/PDF or Download xlsx.

**Manual entry**
1. Select company and month, fill the entry form, Save. Repeat per CN.

## 7. Business rules

- Tax base = freight + fuel surcharge. GST = base x GST %.
- Intra-state: GST is split equally into CGST and SGST. Inter-state: full amount as IGST.
- Amounts are shown to 2 decimal places.
- A bill is uniquely identified by company + billing month.

## 8. Success metrics
- Median time to produce a bill for a 100-CN company-month.
- Number of invoice-number corrections per month (target 0).
- Share of CNs entered by upload vs manual.

## 9. Risks and open questions

| Risk / question | Mitigation / decision needed |
|-----------------|------------------------------|
| Data lives only in one browser (v1) | Regular backup; move to server storage in v2 |
| Customers' xlsx headers vary | Header matching is loose; add a column-mapping screen in v2 |
| Invoice series rules (per financial year? per company?) | Confirm; currently a per-month running series |
| MLM Pro options "Round", "Year Print", "Fuel Add in GST" are not yet replicated | Confirm the desired behaviour for each (see section 4.4 of the TRD) |
| Legal bill format and mandatory GST invoice fields | Verify the bill layout with the accountant before sending to customers |

## 10. Roadmap

| Phase | Contents |
|-------|----------|
| v1 (done) | Company master, manual and xlsx entry, auto numbering, print/xlsx bill, JSON backup |
| v1.1 | Round-off option, "fuel added in GST" toggle, financial-year invoice prefix, bill header with franchise address and GSTIN |
| v2 | Rate chart per company and automatic amount calculation, server storage and login, column mapping on upload, billing-month correction screen |
| v3 | GST report (monthly summary), billing report by company/period, receipts and outstanding |

---

# Part 2: Technical Requirements Document (TRD)

## 1. Architecture

### 1.1 Current (v1)
- Single self-contained HTML page: HTML + CSS + vanilla JavaScript.
- **SheetJS (xlsx 0.18.5)** loaded from cdnjs for reading and writing spreadsheets.
- **Persistence:** browser `localStorage` under key `cbill`, one JSON document.
- **No backend.** Everything runs client-side.
- Hosted as a published page; works on desktop and mobile browsers.

### 1.2 Target (v2)
```
Browser (SPA)  <--HTTPS/JSON-->  API server  <-->  PostgreSQL
   |                               |
   +-- SheetJS (xlsx parse)        +-- PDF generation (server-side, optional)
```
- Frontend: same UI, moved to a framework such as React, or kept as vanilla JS.
- Backend: Node.js (Express/Fastify) or Python (FastAPI).
- Database: PostgreSQL (or SQLite for a single-shop installation).
- Auth: email/password or PIN login with session cookies.

## 2. Data model

### v1 JSON document
```json
{
  "companies": [ { "id","code","name","addr","gst","phone","fuel","tax","ig" } ],
  "entries":   [ { "id","co","month","cn","date","loc","pcs","wt","type","amt","pod" } ],
  "bills":     { "<companyId>|<YYYY-MM>": "INV/2612/001" },
  "seq":       { "<YYYY-MM>": 1 },
  "prefix":    "INV"
}
```

### v2 relational schema
```sql
CREATE TABLE company (
  id uuid PRIMARY KEY, code text, name text NOT NULL, address text,
  gst_no text, phone text, fuel_pct numeric(5,2) DEFAULT 0,
  gst_pct numeric(5,2) DEFAULT 18, is_igst boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE bill (
  id uuid PRIMARY KEY,
  company_id uuid REFERENCES company(id),
  billing_month char(7) NOT NULL,          -- 'YYYY-MM'
  invoice_no text NOT NULL UNIQUE,
  seq int NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE (company_id, billing_month),
  UNIQUE (billing_month, seq)
);

CREATE TABLE entry (
  id uuid PRIMARY KEY,
  bill_id uuid REFERENCES bill(id) ON DELETE CASCADE,
  cn_no text NOT NULL,
  booking_date date, location text,
  pieces int DEFAULT 1, weight_kg numeric(8,2),
  cargo_type text, amount numeric(12,2) NOT NULL,
  pod boolean DEFAULT false
);
CREATE UNIQUE INDEX entry_cn_uq ON entry (cn_no);

CREATE TABLE counter (
  billing_month char(7) PRIMARY KEY,
  last_seq int NOT NULL
);

CREATE TABLE setting (key text PRIMARY KEY, value text);
```

## 3. Invoice number generation

**v1 (single user, single browser):** `seq[month]++`, then `prefix/YYMM/NNN` with NNN zero-padded to 3 digits. A bill record is created once and never regenerated.

**v2 (concurrent users):** generate inside a single DB transaction so numbers stay unique and gap-free:
```sql
BEGIN;
INSERT INTO counter(billing_month,last_seq) VALUES ($1,1)
  ON CONFLICT (billing_month) DO UPDATE SET last_seq = counter.last_seq + 1
  RETURNING last_seq;
-- build invoice_no, INSERT INTO bill(...)
COMMIT;
```
The two UNIQUE constraints on `bill` are the safety net against duplicates.

**Edge cases**
- If the last entry of a bill is deleted, the bill and its number are kept (avoids gaps and number reuse).
- Deleting a company removes its bills, which can leave gaps. Production should soft-delete instead.

## 4. Calculations

### 4.1 Totals
```
freight  = sum(entry.amount)
fuel     = freight * fuel_pct / 100
taxable  = freight + fuel
gst      = taxable * gst_pct / 100
total    = taxable + gst
```
CGST = SGST = gst / 2 unless `is_igst`, where IGST = gst.

### 4.2 Rounding
Display to 2 decimals. Use integer paise or a decimal library in v2 to avoid floating-point drift. An optional round-off line (MLM Pro "Round") rounds the total to the nearest rupee and shows the difference.

### 4.3 Rate chart (v2)
Per company and sector: slab table `(from_g, to_g, rate)` for the first kg, then a per-kg rate beyond 1 kg, with separate tables for cargo class (Surface, "BLK"). Amount is auto-computed from weight, sector and pieces, and can be overridden manually.

### 4.4 Open behaviours to confirm
| MLM Pro option | Proposed behaviour |
|----------------|--------------------|
| Round | Round grand total to the nearest rupee |
| Year Print | Include the financial year in the printed invoice number |
| Fuel Add in GST | When ON, fuel is included in the taxable base (v1 behaviour); when OFF, GST is on freight only |

## 5. xlsx import specification

1. Read the first sheet with `XLSX.read(buffer, {type:'array', cellDates:true})`, convert with `sheet_to_json(ws, {defval:''})`.
2. For each row, resolve the fields by header keywords (see PRD 5.3).
3. Validate: CN and amount present, CN not already in the system.
4. Normalise the date to `YYYY-MM-DD`, adjusted for the time-zone offset so Excel dates do not shift by a day.
5. Insert valid rows into the selected company-month bill, and report counts.
6. **v2:** show a preview table and a column-mapping step before committing; wrap the commit in one transaction.

## 6. Bill generation

- **HTML/print:** a bill is rendered into a DOM block, and a `@media print` stylesheet hides the controls. The user chooses "Save as PDF" in the print dialog.
- **xlsx:** built with `aoa_to_sheet` (header block, item rows, totals) and saved as `<invoice-no>.xlsx` with `/` replaced by `-`.
- **v2 (optional):** server-side PDF (Puppeteer or WeasyPrint) for consistent output and email delivery.

## 7. API design (v2)

| Method | Path | Purpose |
|--------|------|---------|
| GET/POST | `/api/companies` | List / create |
| PUT/DELETE | `/api/companies/:id` | Update / delete |
| GET | `/api/bills?company=&month=` | Bill header + totals |
| POST | `/api/bills` | Create bill (assigns invoice no.) |
| GET/POST | `/api/bills/:id/entries` | List / add entry |
| PUT/DELETE | `/api/entries/:id` | Edit / delete entry |
| POST | `/api/bills/:id/import` | Bulk import (JSON rows from the client parse) |
| GET | `/api/bills/:id/pdf` | Generated PDF |
| GET | `/api/backup` | Full JSON export |

## 8. Non-functional requirements

| Area | Requirement |
|------|-------------|
| Performance | Handle 5,000 entries per bill without UI lag; import of 1,000 rows under 3 s |
| Availability | v1 works offline once loaded (except the first CDN load); v2 targets business-hours uptime |
| Compatibility | Current Chrome, Edge, Safari, Firefox; usable on a phone |
| Usability | Keyboard-friendly entry (Enter to save, F2/F3 shortcuts as in MLM Pro are a v1.1 candidate) |
| Accessibility | Labels on all inputs, sufficient colour contrast, light/dark theme |

## 9. Security and privacy

- v1: data stays in the user's browser, with no transmission. Risk: anyone using the same browser profile can see it.
- v2: HTTPS only, hashed passwords (bcrypt/argon2), session cookies (HttpOnly, SameSite), role-based access (owner vs operator), audit log of edits and deletions.
- Validate and escape all user text (the v1 UI escapes HTML on render to prevent injection through uploaded cells).
- Uploaded files are parsed in memory and not stored.
- Back up the database daily with a retention policy. Customer GST numbers and addresses are business data, so treat them as confidential.

## 10. Error handling

| Case | Behaviour |
|------|-----------|
| Unreadable file | "Could not read that file", with no data change |
| Missing company/month on entry | Inline message, nothing saved |
| Duplicate CN | Confirmation on manual entry; skipped and counted on import |
| Storage unavailable | App still works in-session; user is advised to download a backup |
| Invalid backup file | Alert, with no overwrite |

## 11. Testing

- **Unit:** totals and tax split (including IGST), invoice-number generation, date normalisation, header matching.
- **Import tests:** Excel true dates, text dates, missing columns, blank rows, duplicate CNs, CSV.
- **Concurrency (v2):** parallel bill creation produces unique, sequential numbers.
- **UAT:** compare 3 real company-months against bills produced from MLM Pro; totals must match to the paisa.
- **Print check:** PDF renders on A4 without clipped columns.

## 12. Deployment and operations

- v1: static file, published as a page; no build step.
- v2: containerised API + managed PostgreSQL, automated daily backups, environment-based config, basic monitoring and error logging.
- Migration: export from MLM Pro (companies and past bills) to CSV, then one-time import script. Keep MLM Pro running in parallel for one billing cycle.

## 13. Known limitations (v1)

1. Storage is per browser, with no sync across devices.
2. No login or user roles.
3. No rate chart: amounts come from the upload or manual entry.
4. Fuel is always included in the GST base; there is no round-off option.
5. No billing-month correction screen; to move an entry, edit it under the correct month (currently by re-entering).
6. Bill layout is generic and must be checked against the format required for GST invoices.

## 14. Acceptance criteria (v1)

- [ ] A new company can be registered and edited.
- [ ] Uploading a valid xlsx adds rows and reports added/skipped counts.
- [ ] A duplicate CN is never added silently.
- [ ] The first entry for a company-month creates an invoice number; later entries reuse it.
- [ ] Two different companies in the same month receive consecutive numbers.
- [ ] Bill totals equal freight + fuel + GST, and the CGST/SGST/IGST split is correct.
- [ ] The bill can be printed/saved as PDF and downloaded as xlsx.
- [ ] A backup can be downloaded and restored with identical data.
