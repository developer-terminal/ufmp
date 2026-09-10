# UFMP Software License Agreement

**Product:** University Fee Management Portal (UFMP), also known as FeeFlow  
**Document type:** Perpetual commercial source license with complete operational authority  
**Version:** 1.0  
**Date:** 25 August 2026  
**Companion commercial terms:** `docs/UFMP-Commercial-Proposal.md`

> This is a contract template for sale and handover. Have it reviewed by your counsel and CA before signature. It is not legal or tax advice.

---

## Cover sheet (fill before signing)

| Field | Licensor (seller) | Licensee (buyer / operator) |
|-------|-------------------|-----------------------------|
| Legal name | _______________________________ | _______________________________ |
| Trade name (if any) | _______________________________ | _______________________________ |
| CIN / GSTIN | _______________________________ | _______________________________ |
| Registered address | _______________________________ | _______________________________ |
| Authorised signatory | _______________________________ | _______________________________ |
| Designation | _______________________________ | _______________________________ |
| Email | _______________________________ | _______________________________ |

| Commercial field | Value |
|------------------|--------|
| Effective date | _______________ |
| Package | ☐ A — License only &nbsp; ☐ **B — Recommended** &nbsp; ☐ C — Enterprise |
| License fee (ex-GST) | ₹ _______________ |
| GST @ 18% (or as applicable) | ₹ _______________ |
| Total payable | ₹ _______________ |
| AMC Year 1 | ☐ No &nbsp; ☐ Yes — ₹ _______________ / year (ex-GST) |
| Warranty | ☐ 30 days (A) &nbsp; ☐ **60 days (B)** &nbsp; ☐ 3–6 months included in C |
| Territory | India, and any country where Licensee lawfully operates its education / consultancy business |
| Governing law / courts | Laws of India; courts at _______________ |

Default quote if the cover sheet is left on Package B: **₹27,00,000 ex-GST** + GST, **60-day** warranty, AMC optional.

---

## 1. Background and purpose

1.1 Licensor has developed the University Fee Management Portal (“**Software**”), a web application for student fee operations across Student, Admin, Super Admin, and University roles.

1.2 Licensee wishes to obtain the Software, including source code, and to operate it independently as the system of record for Licensee’s own fee-management business.

1.3 This Agreement grants Licensee **complete operational authority** over the Software after handover: Licensee — not Licensor — controls hosting, data, credentials, branding, configuration, staff access, and day-to-day use. Licensor does not retain a kill-switch, remote disablement, or residual operational control.

---

## 2. Definitions

**Software** means the UFMP / FeeFlow application as delivered at handover: React/Vite frontend, Express API, fee engine, role-based access, reports, import tools, related scripts, configuration examples, and documentation in the delivered repository, including bug-fix updates supplied during warranty or a paid AMC.

**Source Code** means human-readable program files reasonably required to build, deploy, and maintain the Software.

**Operational Data** means all student, fee, payment, university, session, user, log, file, and other records created or imported while Licensee (or its users) operates the Software.

**Handover** means completion of the items in Schedule C.

**Production Environment** means any environment in which Licensee processes live Operational Data.

---

## 3. Grant — complete operational authority

Upon **full payment** of the license fee and **Handover**, Licensor grants Licensee a **perpetual, irrevocable** (except for material uncured breach under clause 12), **worldwide** (for Licensee’s own operations), **non-exclusive** commercial source license, with the following **complete operational authority**. Licensee may, without further consent from Licensor:

### 3.1 Operate

a) Install, run, host, and operate the Software in development, staging, production, backup, and disaster-recovery environments, without limit on student volume or university count for Licensee’s own business.  
b) Choose, change, and own hosting, databases, domains, TLS certificates, email, and related vendor accounts.  
c) Appoint, restrict, and revoke Super Admin and all other operators, staff, contractors, and auditors.  
d) Configure universities, sessions, fee catalogues, academic-year rules, branding, notifications, and all in-product settings.  
e) Use the Software as Licensee’s system of record for fee due, paid, pending, excess, overdue, clearance, and related operations.

### 3.2 Control environments and credentials

a) Hold exclusive operational control of Production Environment credentials after Handover.  
b) Rotate or revoke any credentials previously used by Licensor.  
c) Refuse Licensor access to production except as Licensee expressly authorises in writing (for example under AMC).  
d) Licensor shall not embed, and represents it has not retained, any undisclosed backdoor, time bomb, license server, or remote shut-off in the delivered Software.

### 3.3 Modify, brand, and extend

a) Copy, modify, fork, refactor, and create derivative works of the Source Code **for Licensee’s own internal operations**.  
b) Apply Licensee’s name, logo, colours, domains, and communication templates.  
c) Integrate the Software with Licensee’s own systems (accounting, CRM, messaging) at Licensee’s cost and risk.  
d) Compile, build, and deploy modified versions.

### 3.4 Data authority

a) Licensee **owns all Operational Data**. Licensor claims no ownership of that data.  
b) Licensee may import, export, archive, delete, and migrate Operational Data at will.  
c) After Handover, Licensor shall delete or return any production copies of Operational Data in Licensor’s possession, except copies Licensee asks Licensor to keep for AMC, and except backups that are securely destroyed within 30 days.

### 3.5 Contractors and affiliates

a) Licensee may engage employees, consultants, hosting providers, and developers to operate, host, or modify the Software **solely for Licensee**.  
b) Licensee is responsible for those persons’ confidentiality and for their compliance with this Agreement.

### 3.6 Copies and continuity

a) Make unlimited copies for backup, archive, audit, and business continuity.  
b) Continue operating through corporate reorganisation, provided the successor is bound by this Agreement and is not a software competitor using the Source Code to build a competing product for sale.

---

## 4. What this license does **not** grant

Unless a separate **exclusive IP assignment** or **resale addendum** is signed (typically a premium of 1.5×–2× the license fee, per the commercial proposal):

a) **Copyright stays with Licensor.** This is a license, not a sale of intellectual property.  
b) Licensee shall **not** sell, sublicense, rent, or publish the Source Code or a competing product substantially derived from it to unaffiliated third parties.  
c) Licensee shall **not** operate a multi-tenant white-label SaaS that resells the Software to unrelated consultancies as isolated paying tenants.  
d) Licensee shall **not** remove copyright notices from Source Code except as needed for Licensee branding of the running application UI.  
e) Licensor may license the same Software to other customers. For **exclusive** territorial or market rights, execute a written exclusivity addendum.

Licensee **may** use the Software to serve Licensee’s own students, partner universities, and fee operations. That is operation of Licensee’s business, not resale of the Software.

---

## 5. Delivery of source and Handover

5.1 Licensor shall deliver the Source Code repository (or an equivalent archive), deployment documentation, and a credentials checklist.

5.2 Handover is complete when Schedule C is signed or when Licensee begins live production use, whichever is earlier.

5.3 From Handover, Licensee has complete authority to operate. Licensor’s remaining duties are only warranty, and AMC if purchased.

---

## 6. Third-party components

The Software includes open-source libraries under MIT, Apache-2.0, BSD, and similar terms. Those licenses continue to apply to those components. This Agreement does not reduce rights Licensee already has under those OSS licenses. Licensee is responsible for complying with them in its deployments.

---

## 7. Fees, GST, and payment

7.1 Licensee shall pay the license fee and applicable GST as set out on the cover sheet and in the commercial proposal payment schedule (default Package B: 40% signing, 40% staging UAT sign-off, 20% production go-live and Handover).

7.2 The license in clause 3 becomes **perpetual and irrevocable** only when the license fee is paid in full. Until then, any delivery is a limited evaluation / implementation license and may be withdrawn on written notice if payment remains overdue more than 15 days after a reminder.

7.3 AMC, hosting vendor charges, messaging provider fees, and change requests are separate and not included unless listed on the cover sheet.

---

## 8. Warranty

8.1 During the warranty period on the cover sheet, Licensor shall use reasonable efforts to fix **critical defects** in the delivered Software (failure of a core fee, auth, or data-integrity function when used as documented).

8.2 Warranty does **not** cover: Licensee modifications; third-party outages (Vercel, MongoDB, DNS, SMTP); data imported in a format other than the supported template; misuse; or items listed as out of scope in Schedule B.

8.3 Except for clause 8.1, the Software is provided **as is**. Licensor does not warrant uninterrupted operation, fitness for a particular statutory filing, or that the fee engine matches a future university circular unless that rule is already implemented.

---

## 9. Annual Maintenance Contract (optional)

If AMC is purchased:

a) Licensor provides bug fixes, security patches, dependency updates, and email support during agreed business hours.  
b) AMC does not include new modules, ERP sync, native mobile apps, or multi-tenant white-label, unless quoted separately.  
c) Licensor access to Licensee systems under AMC is **only** as Licensee authorises; Licensee remains the operator.

---

## 10. Confidentiality

Each party shall keep the other party’s non-public information confidential, including Source Code, credentials, and Operational Data. This survives for 5 years after the last disclosure, and indefinitely for Source Code and personal data as required by law.

---

## 11. Data protection

Licensee is the data fiduciary / controller for Operational Data. Licensor acts as a processor only while it has authorised access (implementation, warranty, AMC). Licensor shall not use Operational Data for its own marketing or to train unrelated products.

---

## 12. Term, suspension, and termination

12.1 This Agreement starts on the Effective Date and continues perpetually for the license in clause 3 once paid in full.

12.2 Either party may terminate for **material breach** if the breach is not cured within 30 days of written notice. Non-payment of the license fee is a material breach.

12.3 On termination **before** full payment: Licensee shall stop production use and return or destroy Source Code, except Operational Data which Licensee retains.

12.4 On termination **after** full payment for Licensee’s material breach of clause 4 (unauthorised resale of Source Code): the operational license may be revoked; Licensee must stop distributing the Software to third parties. Licensee may retain Operational Data.

12.5 Clauses 4, 6, 10, 11, 13, and 14 survive termination.

---

## 13. Liability

13.1 Neither party is liable for indirect, incidental, special, or consequential loss, or lost profits, to the extent permitted by law.

13.2 Licensor’s total liability under this Agreement is capped at the license fee actually paid in the 12 months before the claim (or the license fee if paid as a single amount), except for fraud, wilful misconduct, or breach of confidentiality.

13.3 Licensee is solely responsible for statutory fee rules, university contracts, student notices, and operational decisions made while using the Software.

---

## 14. General

14.1 **Entire agreement.** This Agreement, the cover sheet, Schedules A–C, and the signed commercial quote override prior discussions. The commercial proposal is a pricing aid; if it conflicts with this Agreement, **this Agreement prevails**.

14.2 **Assignment.** Licensee may assign this license to a successor of its education / consultancy business with notice. Licensor may assign to a successor of its software business. Neither party may assign to a direct software competitor for the purpose of obtaining the Source Code except as part of a genuine business sale.

14.3 **Notices.** Email to the addresses on the cover sheet is sufficient, with a copy to the registered address for termination notices.

14.4 **Severability.** If a clause is unenforceable, the rest remains in force.

14.5 **Governing law.** Laws of India. Exclusive jurisdiction of the courts named on the cover sheet.

14.6 **Counterparts.** Signed originals, PDF, or legally valid electronic signature are equally effective.

---

## Schedule A — Licensed Software

| Item | Description |
|------|-------------|
| Product name | University Fee Management Portal (UFMP / FeeFlow) |
| Roles | Student, Admin, Super Admin, University |
| Fee engine | Total due / paid / pending / excess / overdue; USD / INR / RUB as implemented |
| Operations | Year-wise and one-time packages; academic-year progression; passout lifecycle; Excel import; dashboards; reports; fee audit logs; clearance; notifications |
| Security | Authentication, RBAC, university scoping as implemented |
| Deliverables | Source repository, `docs/DEPLOY.md`, environment example, handover credentials checklist |
| Not included unless added by CR | Accounting ERP sync; native iOS/Android apps; multi-tenant white-label SaaS; custom reports beyond the delivered suite; SMS/WhatsApp/email provider fees |

---

## Schedule B — Commercial defaults (Package B)

Use these defaults unless the cover sheet states otherwise.

| Item | Default |
|------|---------|
| License (ex-GST) | ₹27,00,000 |
| GST | 18% or as invoiced |
| Includes | Source license; branding; up to 2 weeks configuration (universities, sessions, admins, student import); 60-day critical-bug warranty |
| Payment | 40% signing / 40% staging UAT / 20% go-live + Handover |
| AMC | Optional; 15–20% of license per year (round ask ₹5,00,000 ex-GST on a ₹27L license) |
| Hosting | Licensee-owned Vercel (or equivalent) and MongoDB accounts preferred |

---

## Schedule C — Handover (complete operational authority)

Mark each item. Handover is complete when Licensee signs below or goes live.

| # | Item | Done |
|---|------|------|
| 1 | Source Code delivered (repo access or archive) | ☐ |
| 2 | Production and staging URLs documented | ☐ |
| 3 | Hosting, DNS, and database accounts in **Licensee’s** name (or written plan and date to transfer) | ☐ |
| 4 | Super Admin credentials issued to Licensee; Licensor privileged access revoked or listed for later revoke | ☐ |
| 5 | Environment variables / secrets transferred; Licensor copies destroyed except as Licensee authorises | ☐ |
| 6 | Admin walkthrough completed | ☐ |
| 7 | Student import / fee configuration as agreed for the package | ☐ |
| 8 | Backup / restore responsibility confirmed as Licensee’s (unless AMC says otherwise) | ☐ |
| 9 | No Licensor kill-switch or remote license server remains in the delivered build | ☐ |
| 10 | Warranty end date: _______________ | ☐ |

**Licensee acknowledgement:** Licensee has received the Software and accepts **complete operational authority** from the Handover date. Licensor shall not operate, alter, or disable the Production Environment thereafter except with Licensee’s written request.

Licensee signatory: _________________ Date: _______________

Licensor signatory: _________________ Date: _______________

---

## Signature block

**For Licensor**

Signature: _______________________________  
Name: _______________________________  
Designation: _______________________________  
Date / place: _______________________________  
Stamp / seal (if any):

**For Licensee**

Signature: _______________________________  
Name: _______________________________  
Designation: _______________________________  
Date / place: _______________________________  
Stamp / seal (if any):

---

*UFMP Software License Agreement v1.0 — 25 August 2026. Aligns with the one-time source license + handover model in the commercial proposal. Not a substitute for independent legal review.*
