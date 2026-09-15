# UFMP — Commercial Proposal & Sale Pricing

**Product:** University Fee Management Portal (UFMP)  
**Document type:** Client sale proposal (India education / consultancy)  
**Version:** 1.0  
**Date:** 25 August 2026  

---

## 1. Deal type (locked recommendation)

| Question | Decision |
|----------|----------|
| Primary offer | **One-time source license + handover** |
| Not the default | Pure hosted SaaS (no source) |

**Why this deal type**

- Buyer gets full control of data, branding, and hosting.
- Matches current product maturity (production-ready, multi-role, fee engine).
- Clear one-time capital expense for the client; optional AMC for support.

**SaaS alternative (only if buyer refuses source)**

- Hosted access only: **₹8–12L / year**
- Source code not included unless upgraded to Package B/C later.

**Before final signature, confirm with the buyer in writing:**

- [ ] One-time source license (recommended), **or**
- [ ] Hosted SaaS annual only

Until confirmed, all quotes below assume **one-time source license**.

---

## 2. Development cost baseline (internal)

Use for floor pricing and proposal justification — do not lead with hour logs.

| Metric | Amount (INR)   |
|--------|----------------|
| Fair rebuild / development cost (mid) | **₹28–35L**             |
| Internal effort floor already invested | **₹20–25L** equivalent |
| Western / Gulf rebuild equivalent | **$45k–$90k**               |

**Scope reflected in this cost**

- ~26,000 lines (React/Vite + Express + MongoDB)
- Roles: Student, Admin, Super Admin, University
- Fee engine: Total Due / Received / Pending / Excess / Overdue; USD / INR / RUB
- Year-wise + one-time packages; academic year progression; passout lifecycle
- Excel import, dashboards, reports, fee audit logs, clearance, notifications
- RBAC, university scoping, automated tests, Vercel production deploy

---

## 3. Commercial packages (choose one)

### Package selection (recommended)

| Package | Use when | Ask price (ex-GST) |
|---------|----------|---------------------|
| **A — License only** | Buyer is technical; minimal config help | ₹12–18L |
| **B — Recommended sell** | Standard consultancy / ops team | **₹25–28L** (band ₹22–32L) |
| **C — Enterprise** | Training, docs, longer support needed | ₹35–55L |

**Locked ask for standard proposals: Package B at ₹27,00,000 (ex-GST).**

---

### Package A — License only

| Item | Detail |
|------|--------|
| Price (ex-GST) | ₹12,00,000 – ₹18,00,000 |
| Includes | Running product as-is; deploy to client Vercel/Mongo; basic handover |
| Warranty | 30 days critical bug fix |
| AMC | Optional (see §4) |
| Best for | Teams with in-house IT |

---

### Package B — Recommended sell (default quote)

| Item | Detail |
|------|--------|
| **Quote price (ex-GST)** | **₹27,00,000** |
| Band | ₹22,00,000 – ₹32,00,000 |
| Includes | Source license + branding + 1–2 weeks config (universities, sessions, admins, student import) + **60-day** bug warranty |
| Handover | Deploy docs, admin walkthrough, credentials checklist |
| AMC | Offered as add-on (see §4) |

**International equivalent:** $25,000 – $45,000 one-time.

---

### Package C — Enterprise

| Item | Detail |
|------|--------|
| Price (ex-GST) | ₹35,00,000 – ₹55,00,000 |
| Includes | Everything in B + onboarding training + SOP docs + **3–6 months AMC** (bug fix + small changes) + optional WhatsApp/SMS channel wiring |
| Best for | Larger ops teams needing hand-holding |

---

## 4. GST and AMC line items

### GST (India)

| Line | Calculation (Package B example) |
|------|----------------------------------|
| License (ex-GST) | ₹27,00,000 |
| GST @ 18% | ₹4,86,000 |
| **Total payable** | **₹31,86,000** |

Apply 18% GST on taxable supply unless buyer provides a valid exemption / reverse-charge instruction in writing.

### Annual Maintenance Contract (AMC)

| Rule | Amount |
|------|--------|
| Rate | **15–20% of license / year** |
| On ₹27L license @ 18% | **₹4,86,000 / year** (use **₹5,00,000** as round ask) |
| Includes | Bug fixes, security patches, dependency updates, email support (business hours) |
| Excludes | New modules, ERP sync, mobile apps, multi-tenant white-label (see §5) |

### Hosting (pass-through or markup)

| Item | Monthly (INR) |
|------|----------------|
| Vercel + MongoDB Atlas (typical) | ₹3,000 – ₹8,000 |
| Client-owned accounts | Preferred (client pays vendors directly) |

### Change requests (post-warranty / outside AMC)

| Model | Rate |
|-------|------|
| Time & materials | ₹2,500 – ₹4,000 / hour |
| Fixed CR | Quote per ticket after scope written |

---

## 5. Statement of Work — inclusions & exclusions

### In scope (Packages B/C as applicable)

1. UFMP web application (all four roles).
2. Fee calculation as implemented (due, paid applied to dues, pending, excess separate, overdue, multi-currency).
3. Multi-university fee catalogs and admin/university scoping.
4. Student Excel import (supported template).
5. Dashboards and existing report suite (including Passout Student).
6. Fee update audit logs, payment history, clearance workflows as built.
7. Production deployment to agreed Vercel + MongoDB environment.
8. Warranty period per package; AMC if purchased.

### Explicitly out of scope (contract SOW exclusions)

Do **not** include in base license without a separate signed CR / Phase-2 SOW:

| Exclusion | Notes |
|-----------|--------|
| **Accounting ERP sync** | Tally, QuickBooks, Zoho Books, SAP, etc. |
| **Native mobile apps** | iOS / Android store apps (responsive web is included) |
| **Multi-tenant white-label SaaS** | One codebase serving many unrelated consultancies as isolated tenants with reseller branding marketplace |
| Government / statutory compliance packs | Beyond current auth, audit logs, and RBAC |
| Custom reports beyond the six existing report types | New report designs = CR |
| SMS / WhatsApp / email provider fees | Client pays third-party messaging bills |
| Data migration from third-party systems not using UFMP import template | Scoped separately |
| Exclusive worldwide IP assignment | Default is license; exclusive buyout = premium (negotiate separately, typically 1.5×–2× license) |
| 24×7 support / dedicated on-call | Not in standard AMC |

---

## 6. Negotiation anchors

| Anchor | Amount |
|--------|--------|
| Walk-away floor (source + lite support) | **~₹15,00,000** ex-GST |
| **Target close** | **₹25–28L** ex-GST + AMC |
| Aggressive / quick close | ₹18–22L ex-GST |
| Premium + AMC year 1 (Package C style) | ₹40–50L total year-1 cash |

**Script**

1. Open with Package B at ₹27L + GST + optional ₹5L AMC.
2. If pushed: trade scope (shorter config, no branding) before cutting below ₹22L.
3. Do not go below ₹15L if source code is transferred.

---

## 7. Payment schedule (recommended)

| Milestone | % | Package B (ex-GST) |
|-----------|---|---------------------|
| Contract signing / kickoff | 40% | ₹10,80,000 |
| Staging UAT sign-off | 40% | ₹10,80,000 |
| Production go-live + handover | 20% | ₹5,40,000 |

AMC invoiced annually in advance from go-live anniversary (or monthly if agreed).

---

## 8. Proposal checklist (seller)

- [ ] Buyer confirmed: one-time source **or** SaaS annual
- [ ] Package A / **B** / C selected
- [ ] GST % and invoice entity confirmed
- [ ] AMC yes/no + amount on quote
- [ ] Exclusions (§5) attached to contract SOW
- [ ] Exclusivity / resale rights clarified
- [ ] Hosting accounts owned by client vs seller
- [ ] **UFMP Software License Agreement** signed (`docs/UFMP-Software-License-Agreement.md`) — complete operational authority to buyer after handover

---

## 9. One-page quote (copy block)

```
Product: UFMP — University Fee Management Portal
Deal: One-time source license + handover (Package B)

License (ex-GST):     ₹ 27,00,000
GST @ 18%:            ₹  4,86,000
Total (incl. GST):    ₹ 31,86,000

Optional AMC (Year 1): ₹ 5,00,000 / year (ex-GST) + GST
Hosting:               Client Vercel + MongoDB (est. ₹3–8k/mo)

Includes: branding, up to 2 weeks configuration, 60-day warranty.
Excludes: ERP sync, native mobile apps, multi-tenant white-label,
          custom reports beyond current suite (see SOW §5).
```

---

*Commercial estimates for sales use. Not a formal valuation or tax advice. Adjust GST treatment with your CA.*
