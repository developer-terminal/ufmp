#!/usr/bin/env python3
"""Generate UFMP complete product documentation as a Word (.docx) file."""

from __future__ import annotations

from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

NAVY = RGBColor(0x0F, 0x2C, 0x59)
TEAL = RGBColor(0x0E, 0x74, 0x6A)
MUTED = RGBColor(0x4B, 0x55, 0x63)
BLACK = RGBColor(0x1A, 0x1A, 0x1A)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
HEADER_BG = "0F2C59"
ROW_ALT = "F4F7FB"
ACCENT_BG = "E8F4F2"

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "UFMP-Complete-Product-Documentation.docx"


def shade(cell, hex_color: str) -> None:
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), hex_color)
    shd.set(qn("w:val"), "clear")
    tcPr.append(shd)


def set_run(run, *, size=11, bold=False, color=BLACK, italic=False, font="Calibri"):
    run.font.name = font
    run._element.rPr.rFonts.set(qn("w:eastAsia"), font)
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    run.font.color.rgb = color


def add_page_number(paragraph):
    run = paragraph.add_run()
    fld1 = OxmlElement("w:fldChar")
    fld1.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "
    fld2 = OxmlElement("w:fldChar")
    fld2.set(qn("w:fldCharType"), "end")
    run._r.append(fld1)
    run._r.append(instr)
    run._r.append(fld2)


def setup_styles(doc: Document) -> None:
    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)
    normal.font.color.rgb = BLACK
    normal.paragraph_format.space_after = Pt(8)
    normal.paragraph_format.line_spacing = 1.15

    for name, size, space_before, space_after in [
        ("Heading 1", 18, 18, 8),
        ("Heading 2", 14, 14, 6),
        ("Heading 3", 12, 10, 4),
    ]:
        st = styles[name]
        st.font.name = "Calibri"
        st.font.bold = True
        st.font.size = Pt(size)
        st.font.color.rgb = NAVY
        st.paragraph_format.space_before = Pt(space_before)
        st.paragraph_format.space_after = Pt(space_after)


def h1(doc, text):
    doc.add_heading(text, level=1)


def h2(doc, text):
    doc.add_heading(text, level=2)


def h3(doc, text):
    doc.add_heading(text, level=3)


def p(doc, text, *, bold=False, italic=False, size=11, color=BLACK, center=False):
    para = doc.add_paragraph()
    if center:
        para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = para.add_run(text)
    set_run(run, size=size, bold=bold, italic=italic, color=color)
    return para


def bullets(doc, items, *, numbered=False):
    style = "List Number" if numbered else "List Bullet"
    for item in items:
        para = doc.add_paragraph(style=style)
        run = para.add_run(item)
        set_run(run, size=11)


def table(doc, headers, rows, col_widths=None):
    tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
    tbl.style = "Table Grid"
    tbl.autofit = True
    for i, header in enumerate(headers):
        cell = tbl.rows[0].cells[i]
        cell.text = ""
        run = cell.paragraphs[0].add_run(header)
        set_run(run, size=10, bold=True, color=WHITE)
        shade(cell, HEADER_BG)
        cell.paragraphs[0].paragraph_format.space_after = Pt(2)
    for r_i, row in enumerate(rows):
        for c_i, value in enumerate(row):
            cell = tbl.rows[r_i + 1].cells[c_i]
            cell.text = ""
            run = cell.paragraphs[0].add_run(str(value))
            set_run(run, size=10)
            if r_i % 2 == 1:
                shade(cell, ROW_ALT)
            cell.paragraphs[0].paragraph_format.space_after = Pt(2)
    if col_widths:
        for row in tbl.rows:
            for i, w in enumerate(col_widths):
                row.cells[i].width = Inches(w)
    doc.add_paragraph()
    return tbl


def formula(doc, text):
    para = doc.add_paragraph()
    para.paragraph_format.left_indent = Inches(0.25)
    para.paragraph_format.space_before = Pt(4)
    para.paragraph_format.space_after = Pt(8)
    run = para.add_run(text)
    set_run(run, size=11, italic=True, color=TEAL, font="Consolas")


def cover(doc: Document) -> None:
    for _ in range(3):
        doc.add_paragraph()
    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = title.add_run("UFMP")
    set_run(run, size=36, bold=True, color=NAVY)
    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = sub.add_run("University Fee Management Portal")
    set_run(run, size=20, color=TEAL)
    aka = doc.add_paragraph()
    aka.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = aka.add_run("also known as FeeFlow")
    set_run(run, size=12, italic=True, color=MUTED)

    p(doc, "Complete Product, Technical, Operations & License Documentation", size=14, bold=True, center=True, color=NAVY)
    p(
        doc,
        "Features · Technology stack · Calculation logic · Algorithms · Security · "
        "Protections · Limitations · Setup · Usage · Software license",
        size=11,
        italic=True,
        center=True,
        color=MUTED,
    )

    doc.add_paragraph()
    table(
        doc,
        ["Field", "Value"],
        [
            ["Product", "UFMP / FeeFlow — University Fee Management Portal"],
            ["Document type", "Complete product and operations manual"],
            ["Version", "1.0"],
            ["Date", date.today().strftime("%d %B %Y")],
            ["Classification", "Proprietary — licensed software documentation"],
            ["Live production URL", "https://feeflow-portal.vercel.app"],
            ["License", "UFMP Proprietary Source License (not open source)"],
            ["Companion contracts", "UFMP Software License Agreement · Commercial Proposal"],
        ],
    )
    p(
        doc,
        "This document describes the software as implemented at handover. It is intended for "
        "operators, administrators, implementers, and the Licensee’s technical staff. It is not "
        "legal or tax advice. The signed UFMP Software License Agreement prevails if wording conflicts.",
        italic=True,
        color=MUTED,
    )
    doc.add_page_break()


def section_intro(doc):
    h1(doc, "1. Purpose of this document")
    p(
        doc,
        "UFMP is a production web application for managing student university fees for MBBS "
        "consultancy operations. It is the system of record for student identity (SDM ID), "
        "fee due / paid / pending / excess / overdue, installment ledgers, university catalogues, "
        "academic sessions, reports, and role-based staff access.",
    )
    p(
        doc,
        "This manual covers everything required to understand, deploy, operate, and license the product:",
    )
    bullets(
        doc,
        [
            "Product features by role (Student, Admin, Super Admin, University).",
            "Technology stack, architecture, and data stores.",
            "Fee calculation logic, academic-year algorithms, import, passout, and reporting.",
            "Security controls, access protection, file safety, and audit.",
            "Known limitations and contractual exclusions.",
            "Local, Vercel, and VPS setup.",
            "Day-to-day usage for each portal.",
            "The proprietary license created for sale and handover.",
        ],
    )


def section_overview(doc):
    h1(doc, "2. Product overview")
    h2(doc, "2.1 What UFMP does")
    p(
        doc,
        "UFMP tracks every student’s fee position across partner universities and six-year MBBS "
        "admission batches (sessions such as 2024–2030). Staff record payments as numbered "
        "installments with amount, conversion rate, payment mode, and Retain By / Office. "
        "Dashboards and reports convert mixed currencies to USD for a single operational view.",
    )
    h2(doc, "2.2 Who uses it")
    table(
        doc,
        ["Role", "Login", "Primary job"],
        [
            ["Student", "SDM ID + password", "View own profile, fees, payments, and notices"],
            ["Admin", "Email + password", "Students, fees, universities, sessions, reports, import"],
            ["Super Admin", "Email + password", "All of the above plus admins, university users, edit approvals, audit logs"],
            ["University", "Email + password", "Read-only dashboard and student list for assigned university"],
        ],
    )
    h2(doc, "2.3 Core objects")
    bullets(
        doc,
        [
            "Student — identity, SDM ID, session, university, package type, fee caches, installment ledger.",
            "University — code, name, session-specific fee catalogues (tuition, hostel, mess, totals).",
            "Session — six-year admission batch (start year to start year + 6).",
            "Installment / payment history — dated ledger rows with mode, rate, USD/INR amounts, retain-by.",
            "User — staff or student login account with role, permissions, and university scope.",
            "Fee update log — audit of changes to due / paid / pending and installment edits.",
            "Activity log — staff actions (login, export, student CRUD, imports).",
        ],
    )


def section_features(doc):
    h1(doc, "3. Features")
    h2(doc, "3.1 Public / authentication")
    bullets(
        doc,
        [
            "Login page with branded hero: email for staff, SDM ID for students.",
            "Forgot password and reset password (email token; SMTP required).",
            "Forced password change when mustChangePassword is set (bootstrap / first login).",
            "Remember-me session on the client; server JWT expiry default 8 hours.",
        ],
    )
    h2(doc, "3.2 Student portal")
    bullets(
        doc,
        [
            "My Profile — personal, academic, and contact details (read-oriented).",
            "Fee Details — total due, paid, pending, overdue; year-wise components where stored.",
            "Payment History — installment list with mode, amount, date, proofs when present.",
            "Notifications — fee reminders and in-app notices.",
            "Settings — password change; profile edits require admin (students cannot self-edit core records).",
            "Students see only their own record (ownership check on every student API).",
        ],
    )
    h2(doc, "3.3 Admin portal")
    bullets(
        doc,
        [
            "Dashboard — student counts, paid / pending / overdue, university table (USD, A–Z).",
            "Students list — search (name + SDM ID), university/session/year/status/currency filters, pagination (30).",
            "Add Student — multi-step form: identity, family, university/session/package, fees, hostel, documents.",
            "View / Edit Student — edit locked until Super Admin approves an edit request.",
            "Fee Update — Total Due / Received / Pending plus installment 1–N (amount, rate, mode, Retain By / Office, receipt).",
            "University Fee Structure — per-university catalogues by session; sorted A–Z.",
            "Academic Session — manage admission batches.",
            "Report Generation — seven report cards (see §3.6).",
            "Payment History — cross-student payment browse.",
            "Modifications — countries, branches, counsellors, and related lists.",
            "CSV/Excel student import with university, session, and year selected at import time.",
            "Sample CSV download for Excel data entry.",
            "Bulk fee reminders (email / WhatsApp / SMS channels; max 50; 24-hour cooldown).",
            "Passout — auto when 6th-year fees complete, or manual mark.",
        ],
    )
    h2(doc, "3.4 Super Admin portal")
    bullets(
        doc,
        [
            "Management dashboard and analytics.",
            "All students (with the same import/sample tools).",
            "Admin user management and permission flags.",
            "University portal user accounts (scoped to one university).",
            "Student edit-request approval / rejection.",
            "Same report suite as Admin.",
            "Activity audit logs (exports, CRUD, imports, logins).",
        ],
    )
    h2(doc, "3.5 University portal")
    bullets(
        doc,
        [
            "Dashboard and student list limited to the university bound to the login.",
            "Cannot create or delete students or change fees outside that scope.",
        ],
    )
    h2(doc, "3.6 Reports")
    table(
        doc,
        ["Report", "What it shows"],
        [
            ["University-Wise Fees", "Per university and session: total due, received, pending (USD) with student counts"],
            ["Batch-Wise (Current vs Last)", "Last-year batch pending vs current batch (pending + current fee)"],
            ["Package vs Yearly", "Pending split: Per Year vs One Time, with counts"],
            ["Pending Fee (>, =, or <)", "Universities matching a fee amount rule; pending and collected"],
            ["Mode Payment Type", "Received amounts by Quick, Meduhub, Direct-U/I/E, Other"],
            ["Passout Student", "Graduated students with payment history and fee-update audit"],
            ["Master Student Data", "One row per student: fee type, each instalment (amount, rate, mode), fixed/pending/paid, payment mode, Retain By / Office; CSV/Excel export"],
        ],
    )
    h2(doc, "3.7 Import and export")
    bullets(
        doc,
        [
            "Student import: CSV / XLSX / XLS. Required in file: Student Name and SDM ID. University, session, and year are applied from the import dialog to every row.",
            "Import modes on the server: dry-run, upsert (UI default), insert-only, replace (destructive; gated).",
            "Duplicate SDM IDs in the sheet are rejected; existing SDM IDs are updated on upsert.",
            "Student list export (CSV) with the same filters as the list; export is permission-gated and may require location confirmation on the client.",
            "Report export: CSV and Excel for the active report result set.",
        ],
    )
    h2(doc, "3.8 Notifications")
    bullets(
        doc,
        [
            "Email via SMTP (pending-fee reminders, password reset).",
            "WhatsApp Cloud API when token and phone number ID are configured.",
            "SMS placeholder — UI shows not configured until a provider is wired.",
            "Batch notify capped at 50 students; 24-hour reminder cooldown per student.",
        ],
    )


def section_stack(doc):
    h1(doc, "4. Technology stack")
    h2(doc, "4.1 Frontend")
    table(
        doc,
        ["Component", "Choice"],
        [
            ["UI library", "React 19 + TypeScript"],
            ["Bundler", "Vite 8"],
            ["Routing", "React Router 7"],
            ["Styling", "Tailwind CSS v4"],
            ["Components", "Radix UI primitives (ShadCN-style)"],
            ["Forms", "React Hook Form"],
            ["Charts", "Recharts"],
            ["Motion", "Framer Motion"],
            ["Icons", "Lucide"],
            ["Spreadsheets (client)", "xlsx (SheetJS) for parse/export helpers"],
        ],
    )
    h2(doc, "4.2 Backend")
    table(
        doc,
        ["Component", "Choice"],
        [
            ["Runtime", "Node.js 20+"],
            ["API", "Express 5 (TypeScript via tsx)"],
            ["Database", "MongoDB (Mongoose 9)"],
            ["Auth tokens", "JSON Web Tokens (jsonwebtoken)"],
            ["Password hashing", "bcryptjs"],
            ["Validation", "Zod"],
            ["HTTP security headers", "Helmet"],
            ["CORS", "cors (explicit origin list; wildcard forbidden)"],
            ["Uploads", "Multer (memory) + private disk/storage"],
            ["Email", "Nodemailer"],
            ["Excel import", "xlsx"],
        ],
    )
    h2(doc, "4.3 Hosting and operations")
    bullets(
        doc,
        [
            "Production (current): Vercel — static dist/ plus /api serverless entry; MongoDB Atlas.",
            "Alternative: VPS (Nginx + TLS + PM2 + Node on port 4000) as documented in docs/DEPLOY.md.",
            "Local: npm run dev:all — API on 4000, Vite on 5173 with /api proxy.",
            "Tests: Node test runner (tsx --test) covering auth, scope, fees, import, passout, files, list APIs.",
        ],
    )
    h2(doc, "4.4 Third-party licenses")
    p(
        doc,
        "npm packages remain under their own licenses (MIT, Apache-2.0, BSD, and similar). "
        "Those licenses are not replaced by the UFMP proprietary license. Operators must keep "
        "attribution in node_modules / lockfile as required by those licenses.",
    )


def section_architecture(doc):
    h1(doc, "5. Architecture")
    h2(doc, "5.1 Runtime layout")
    formula(doc, "Browser (React SPA)  →  HTTPS  →  Express API  →  MongoDB Atlas")
    p(
        doc,
        "On Vercel, /api/* is rewritten to the serverless API bundle. On VPS, Nginx terminates TLS "
        "and proxies /api to Node. Uploaded files are stored privately and served only through "
        "authenticated /api/files/:id — never as public static files.",
    )
    h2(doc, "5.2 Request security path")
    bullets(
        doc,
        [
            "Helmet security headers on all API responses.",
            "JWT extracted from Authorization: Bearer.",
            "Token version checked so logout/password-change can invalidate old tokens.",
            "Role gate (authenticate) then optional permission flag (requirePermission).",
            "University scope filter applied to student list/stats/export queries.",
            "Student routes additionally require record ownership.",
        ],
    )
    h2(doc, "5.3 Data integrity model")
    p(
        doc,
        "Authoritative fee math lives in server/feeCalc.ts, server/feeModel.ts, and "
        "server/feeCalculationService.ts. Stored totalFee, paidFee, and pendingFee are "
        "denormalized caches updated on mutations. List/dashboard aggregations read the cache "
        "(converted to USD in Mongo). Detail screens use the same scalars. A reconcile script "
        "(npm run fee:reconcile) can detect cache drift against the ledger.",
    )


def section_calc(doc):
    h1(doc, "6. Calculation logic and algorithms")
    h2(doc, "6.1 Canonical fee identity")
    p(doc, "All fee positions start from three integers in the student’s native currency:")
    formula(doc, "Pending = Fixed − Received")
    bullets(
        doc,
        [
            "Fixed (Total Due) — rounded finite number; invalid → 0.",
            "Received (Paid) — non-negative; negatives/NaN → 0; rounded.",
            "Pending — can be negative. Negative pending is Excess (credit / overpayment).",
            "Pending outstanding — max(0, Pending).",
            "Excess — abs(Pending) when Pending < 0, else 0.",
        ],
    )
    p(doc, "When a payment ledger exists, Received is the sum of successful installments (status success or blank). Failed rows are ignored. If the ledger is empty, Received falls back to stored paidFee.")

    h3(doc, "Payment status")
    table(
        doc,
        ["Status", "Rule"],
        [
            ["paid", "Pending ≤ 0 and Received > 0"],
            ["partial", "Received > 0 and Pending > 0 (and not overdue)"],
            ["pending", "Received ≤ 0 and Pending > 0"],
            ["overdue", "Overdue amount > 0 and Pending > 0"],
        ],
    )

    h2(doc, "6.2 Currencies and reporting USD")
    p(doc, "Supported student currencies: USD, INR, RUB. Labels such as Rs, ₹, Ruble, $ are normalized.")
    formula(doc, "1 USD = 98.5 INR")
    formula(doc, "1 RUB = 1.7 INR")
    formula(doc, "USD = INR ÷ 98.5     (dashboard / report aggregation)")
    p(
        doc,
        "Admin dashboards and reports display USD. INR student amounts are converted in Mongo "
        "before $sum so mixed-currency universities are not double-counted as dollars. RUB goes "
        "INR then USD. Fee Update screens keep the student’s native currency.",
    )
    p(
        doc,
        "Installment conversion: for INR entries, amountUsd = inrAmount / rate (the rate entered "
        "on Fee Update, not necessarily 98.5). USD entries store amount as dollars. Direct-E "
        "mode is treated as Euro for the Mode Payment Type report.",
    )

    h2(doc, "6.3 Package types")
    table(
        doc,
        ["Type", "How it is detected", "Behaviour"],
        [
            ["Yearly (Per Year)", "packageType / mode is not one-time/package", "Fees can advance with academic year; overdue upcoming fee can appear after 10 August"],
            ["Package (One Time)", "packageType/mode contains “one” or equals “package”", "Single package total; overdue (upcoming year fee) is always 0"],
        ],
    )

    h2(doc, "6.4 Academic year progression (IST)")
    p(
        doc,
        "The academic calendar uses Asia/Kolkata. The year rolls forward the day after 10 August "
        "(from 11 August). On or before 10 August, the academic reference year is calendar year − 1.",
    )
    formula(doc, "effectiveYear = clamp(enrollmentYearOfStudy + max(0, academicReferenceYear − sessionStartYear), 1, 6)")
    bullets(
        doc,
        [
            "Sessions are six-year batches: 2024–2030, 2025–2031, 2026–2032, etc.",
            "If yearManualOverride is set, that year is used instead of auto progression.",
            "Study year is always clamped to 1–6.",
            "Billing academic year label looks like 2026-27 after the August rollover.",
        ],
    )

    h2(doc, "6.5 Overdue (upcoming fee)")
    p(
        doc,
        "Overdue in UFMP is not “old unpaid balance.” It is the upcoming catalogue fee for the "
        "current study year after academic-year transition, shown separately from Total Due.",
    )
    bullets(
        doc,
        [
            "One-time package → overdue = 0.",
            "Study year 1 → overdue = 0.",
            "If yearFees already contains a row for the current billing year, overdue = 0 (already applied).",
            "Before 11 August → overdue = 0.",
            "After rollover, overdue = university catalogue combined fixed for the student’s current study year and session.",
        ],
    )

    h2(doc, "6.6 Passout (graduation)")
    bullets(
        doc,
        [
            "Auto: study year ≥ 6, total due > 0, paid > 0, pending = 0, overdue = 0, no outstanding yearFees rows; status not Rusticated/Withdrawn.",
            "Manual: admin marks passout (permission: canEditStudents).",
            "Record stores passedOutAt, passoutReason (auto/manual), and marking admin.",
        ],
    )

    h2(doc, "6.7 SDM ID")
    formula(doc, "canonical SDM ID = rus-sdm- + lowercase bare id")
    p(
        doc,
        "Lookups accept 14726, RUS-SDM-14726, and rus-sdm-14726 as the same student. "
        "Student login uses SDM ID + password. Staff login uses email + password.",
    )

    h2(doc, "6.8 Retain By / Office")
    p(
        doc,
        "On Fee Update, Retain By / Office is auto-filled from payment mode: Direct-U / Direct-I / "
        "Direct-E → “Directly Paid in University”; Quick / Meduhub / Other → “Directly Paid for Remittance”. "
        "Imported historical data may contain free-text offices (branch names, adjustments). "
        "Master Student Data lists distinct retain-by values per student (case-insensitive de-duplication).",
    )

    h2(doc, "6.9 Import algorithm")
    bullets(
        doc,
        [
            "Find a header row containing both “SDM ID” and “Student Name” (aliases supported).",
            "Skip blank rows. Require name + SDM ID. Canonicalize SDM ID.",
            "Reject duplicate SDM IDs inside the file.",
            "Resolve year from Year column, Course column, or Session; UI placement overrides when selected.",
            "Resolve university from sheet or from the selected university code.",
            "Parse Fixed / Received / Pending; recalculate pending = fixed − received if the sheet pending disagrees (warning).",
            "Optional installment columns: Installment N Amount / Date / Mode.",
            "Upsert: insert unknown SDM IDs; update existing; refuse silently moving a student to another university code (conflict).",
            "Replace mode deletes that university’s students first and is disabled unless IMPORT_ALLOW_DESTRUCTIVE=true and confirm-delete=DELETE-STUDENTS.",
        ],
    )

    h2(doc, "6.10 Dashboard aggregation")
    p(
        doc,
        "Student stats convert each amount with a Mongo _usdFactor (INR ÷ 98.5, RUB via INR, else 1) "
        "before summing, then fold totals into USD buckets. This prevents INR raw sums from being "
        "labelled as dollars.",
    )


def section_security(doc):
    h1(doc, "7. Security, protections, and compliance posture")
    h2(doc, "7.1 Authentication")
    bullets(
        doc,
        [
            "Passwords hashed with bcrypt; never stored in plain text.",
            "JWT access tokens signed with JWT_SECRET (minimum 32 characters in production; weak placeholders rejected).",
            "tokenVersion invalidates outstanding tokens after password change / forced rotate.",
            "Generic login errors (“Invalid email or password” / “Invalid SDM ID or password”) to reduce user enumeration.",
            "Dummy bcrypt compare when the account is missing (timing hardening).",
            "Inactive / suspended accounts cannot log in.",
            "Login rate limit: default 5 attempts per identifier and 20 per IP per 15-minute window (configurable).",
        ],
    )
    h2(doc, "7.2 Authorisation (RBAC)")
    table(
        doc,
        ["Permission", "Typical use"],
        [
            ["canEditStudents", "Create/patch students, passout, import"],
            ["canUpdateFees", "Fee update, notify, year patch"],
            ["canDeleteStudents", "Delete student (default off for unspecified admin flags)"],
            ["canManageUniversities", "University catalogue edits"],
            ["canViewReports", "Reports / export"],
            ["canProcessClearance", "Clearance workflows"],
        ],
    )
    p(doc, "Super Admin always passes permission checks. University users are scoped to one university. Admins with an empty managed-university list see all universities; a non-empty list restricts queries and creates.")

    h2(doc, "7.3 Record protection")
    bullets(
        doc,
        [
            "Students can only read their own student, payments, and documents.",
            "University scope is enforced in Mongo filters (code, aliases such as MSU ↔ MARSU, name, id).",
            "Student name/SDM edits by Admin require Super Admin approval (edit-request workflow).",
            "Production API errors do not include stack traces.",
            "Health endpoint reports status, database connected/degraded, uptime, version — no secrets.",
        ],
    )
    h2(doc, "7.4 Files and uploads")
    bullets(
        doc,
        [
            "Magic-byte sniffing; client MIME/extension is not trusted alone.",
            "Allowed: PDF, JPEG, PNG, WebP, DOC, DOCX. ZIP allowed only if it is a real DOCX (word/).",
            "Blocked: exe, scripts, html, svg, xml, archives, php, etc.",
            "Path traversal blocked; storage names are UUID + detected extension.",
            "Default max size ~10 MB (UPLOAD_MAX_BYTES).",
            "Downloads require a logged-in user authorised for that file.",
            "Student import files are parsed in memory and not stored as public assets.",
        ],
    )
    h2(doc, "7.5 HTTP and configuration")
    bullets(
        doc,
        [
            "Helmet headers; CORS_ORIGIN must be explicit domains (never *).",
            "JSON body limit 5 MB.",
            ".env must never be committed. JWT_SECRET must be unique per environment.",
            "On VPS, Nginx should deny /.env, /.git, /server, /node_modules, /storage, /uploads.",
        ],
    )
    h2(doc, "7.6 Audit")
    bullets(
        doc,
        [
            "ActivityLog for staff actions (exports, student changes, imports).",
            "FeeUpdateLog with previous/new values, deltas, and installment changes.",
            "ImportRun rows for spreadsheet imports (counts, mode, actor).",
            "Export actions can require browser geolocation confirmation on the client.",
        ],
    )
    h2(doc, "7.7 What this is not")
    p(
        doc,
        "UFMP implements operational security for a consultancy portal. It is not a certified "
        "ISO 27001 / SOC 2 / DPDP compliance pack, not a payment gateway (no card capture), "
        "and not a substitute for the Licensee’s statutory privacy programme. Licensee is the "
        "data fiduciary / controller for operational data.",
    )


def section_limits(doc):
    h1(doc, "8. Limitations and exclusions")
    h2(doc, "8.1 Product limitations")
    bullets(
        doc,
        [
            "Designed for MBBS six-year batches and the implemented university catalogue set; other courses need configuration/change requests.",
            "Reporting FX rates (98.5 / 1.7) are configured constants, not live market feeds.",
            "Login rate limits are in-memory per process (reset on serverless cold start / multi-instance).",
            "SMS channel is not implemented; UI reports “not configured”.",
            "Clearance UI exists but is not in the default admin sidebar.",
            "README demo-login table is historical UI copy; production uses real JWT auth.",
            "Student self-service cannot change core profile/fees.",
            "Import replace can wipe a university’s students — gated and not exposed in the UI.",
            "No native iOS/Android apps (responsive web only).",
            "No Tally / Zoho / SAP accounting sync.",
            "No multi-tenant white-label SaaS marketplace (one operator org per licensed deployment).",
        ],
    )
    h2(doc, "8.2 Contractual exclusions (from the commercial SOW)")
    table(
        doc,
        ["Exclusion", "Notes"],
        [
            ["Accounting ERP sync", "Separate change request"],
            ["Native mobile apps", "Responsive web is included"],
            ["Multi-tenant white-label resale", "Needs a separate addendum"],
            ["Custom reports beyond the delivered suite", "Master Student Data is included; new designs are CRs"],
            ["Messaging provider fees", "SMTP / WhatsApp / SMS billed to operator"],
            ["Migration from non-template sources", "Scoped separately"],
            ["Exclusive worldwide IP assignment", "Default is license, not IP sale"],
            ["24×7 on-call", "Not in standard AMC"],
        ],
    )
    h2(doc, "8.3 Operational caveats")
    bullets(
        doc,
        [
            "Fee engine matches implemented university rules, not every future circular unless coded.",
            "Warranty does not cover Licensee code changes, third-party outages, or bad import files.",
            "Database backups are the operator’s responsibility unless AMC says otherwise.",
            "Vercel serverless has payload and duration limits; very large imports should use the CLI script on a machine with Mongo access.",
        ],
    )


def section_setup(doc):
    h1(doc, "9. Guide to setup")
    h2(doc, "9.1 Prerequisites")
    bullets(
        doc,
        [
            "Node.js 20 or newer, npm, Git.",
            "MongoDB Atlas (or local MongoDB) connection string.",
            "A 32+ character random JWT_SECRET.",
            "For production: a hosting account (Vercel or VPS) and a domain.",
        ],
    )
    h2(doc, "9.2 Local development")
    bullets(
        doc,
        [
            "Copy .env.example to .env. Set MONGODB_URI, JWT_SECRET, CORS_ORIGIN=http://localhost:5173.",
            "npm install",
            "Optional seed: npm run reset:students -- --confirm then npm run verify:students (never against production).",
            "First staff user: POST /api/auth/bootstrap-admin with { name, email, password } (password min 12 chars), or set BOOTSTRAP_SUPERADMIN_EMAIL / BOOTSTRAP_SUPERADMIN_PASSWORD.",
            "npm run dev:all — API http://localhost:4000 , UI http://localhost:5173",
            "Health: GET http://localhost:4000/api/health → { \"status\": \"ok\" }",
        ],
        numbered=True,
    )
    h2(doc, "9.3 Environment variables")
    table(
        doc,
        ["Variable", "Required", "Purpose"],
        [
            ["MONGODB_URI", "Yes", "Database connection"],
            ["JWT_SECRET", "Yes", "Token signing; ≥ 32 chars in production"],
            ["JWT_EXPIRES_IN", "No", "Default 8h"],
            ["PORT", "No", "Default 4000"],
            ["CORS_ORIGIN", "Yes", "Exact frontend origin(s), comma-separated"],
            ["SMTP_*", "For email", "Reminders and password reset"],
            ["WHATSAPP_*", "For WhatsApp", "Cloud API outbound"],
            ["UPLOAD_DIR / UPLOAD_MAX_BYTES", "No", "Private files; default ~10MB"],
            ["LOGIN_RATE_*", "No", "Attempt window and caps"],
            ["BOOTSTRAP_*", "First boot", "Create initial staff if missing"],
        ],
    )
    p(doc, "Never commit .env or live credentials. Rotate secrets after handover.")

    h2(doc, "9.4 Vercel production")
    bullets(
        doc,
        [
            "Project feeflow-portal; vercel.json rewrites /api/:path* to the API and SPA routes to index.html.",
            "Set MONGODB_URI, JWT_SECRET, CORS_ORIGIN=https://feeflow-portal.vercel.app (and custom domain if any) in Vercel env.",
            "Deploy: npx vercel deploy --prod --yes",
            "Use a separate database for preview/staging. Never run reset:students on production.",
        ],
        numbered=True,
    )
    h2(doc, "9.5 VPS production (optional)")
    p(doc, "See docs/DEPLOY.md for the full Nginx + PM2 + Certbot procedure. Summary:")
    bullets(
        doc,
        [
            "Install Node 20, Nginx, Certbot, PM2, tsx.",
            "Clone to /var/www/feeflow, configure .env, npm ci --omit=dev, npm run build.",
            "pm2 start ecosystem.config.cjs; pm2 save; pm2 startup.",
            "Copy docs/nginx-production.conf, enable site, certbot --nginx.",
            "Health check https://your-domain/api/health.",
        ],
    )
    h2(doc, "9.6 Useful npm scripts")
    table(
        doc,
        ["Script", "Use"],
        [
            ["npm run dev:all", "API + Vite together"],
            ["npm run build", "Typecheck + production frontend"],
            ["npm test", "Automated server tests"],
            ["npm run import:students", "CLI Excel import (dry-run by default)"],
            ["npm run fee:reconcile", "Compare stored vs calculated fee caches"],
            ["npm run sdm:audit / sdm:normalize", "SDM ID normalisation"],
        ],
    )


def section_usage(doc):
    h1(doc, "10. Guide to usage")
    h2(doc, "10.1 Sign in")
    table(
        doc,
        ["Who", "Identifier", "Lands on"],
        [
            ["Student", "SDM ID (with or without rus-sdm- prefix) + password", "/student/profile"],
            ["Admin", "Staff email + password", "/admin"],
            ["Super Admin", "Staff email + password", "/super-admin"],
            ["University user", "Staff email + password", "/university"],
        ],
    )
    p(doc, "Use Forgot password if SMTP is configured. After bootstrap, change the initial password immediately.")

    h2(doc, "10.2 Daily admin workflow")
    bullets(
        doc,
        [
            "Open Dashboard to scan pending and overdue in USD.",
            "Filter Students by university (recommended first), then session / year / status.",
            "Add one student via Add Student, or many via Sample CSV + Import Data.",
            "Record money on Fee Update: set totals if needed, then save each installment (mode auto-sets Retain By / Office; upload proof).",
            "If a student’s name or SDM must change, raise an edit request; Super Admin approves.",
            "Run reports before collections meetings; export CSV/Excel.",
            "Send pending-fee reminders in batches of at most 50.",
            "When a 6th-year student is fully paid, passout is automatic; otherwise mark manually.",
        ],
        numbered=True,
    )

    h2(doc, "10.3 Importing students (Excel)")
    bullets(
        doc,
        [
            "On Students or Add Student, click Sample CSV. Open in Excel (keep the header row).",
            "Fill Student Name, SDM ID, Phone, Email, Course (usually MBBS), Branch, Counsellor, Admission Type (Fresh), Mode (Per Year or one-time), Currency, Fixed, Received, Pending.",
            "Session, University, and Year columns may stay blank.",
            "Click Import Data. Select University, Session, and Year of study. Choose the filled file. Import.",
            "Review inserted / updated / invalid counts. Fix invalid rows (missing SDM, bad email/phone) and re-import (upsert updates existing SDM IDs).",
        ],
        numbered=True,
    )
    p(doc, "Sample header row:")
    formula(
        doc,
        "S.No., Session, Course, Branch, Counsellor, Student Name, Admission Type, SDM ID, Mode, Currency, Fixed, Received, Pending, Phone, Email, University, Year",
    )

    h2(doc, "10.4 Master Student Data report")
    bullets(
        doc,
        [
            "Admin → Report Generation → Master Student Data.",
            "Filter by university and session.",
            "Preview shows each instalment (amount, conversion rate, mode), then Fixed, Pending, Paid, Payment Mode, Retain By / Office.",
            "Export CSV or Excel for the full filtered set (not only the current page).",
        ],
    )

    h2(doc, "10.5 Super Admin duties")
    bullets(
        doc,
        [
            "Create Admin and University users; assign managed university codes and permissions.",
            "Approve or reject student edit requests.",
            "Review Activity Audit Logs after bulk export or import.",
            "Keep JWT_SECRET, Mongo, and SMTP credentials only in the operator’s vault after handover.",
        ],
    )

    h2(doc, "10.6 University user")
    p(doc, "Use Dashboard and Students to review that university’s cohort. Fee posting and imports remain Admin/Super Admin functions.")

    h2(doc, "10.7 Student user")
    p(doc, "Sign in with SDM ID. Check Fee Details and Payment History. Contact the consultancy if a receipt is missing; students cannot edit the ledger.")


def section_license(doc):
    h1(doc, "11. License (as created for this product)")
    p(
        doc,
        "UFMP is proprietary. It is not MIT, GPL, or any open-source license. Two artifacts define the legal position:",
    )
    bullets(
        doc,
        [
            "LICENSE (repository root) — SPDX LicenseRef-UFMP-Proprietary. Source may not be used in production until a signed UFMP Software License Agreement is paid in full.",
            "docs/UFMP-Software-License-Agreement.md — perpetual commercial source license with complete operational authority after handover.",
        ],
    )
    h2(doc, "11.1 Repository LICENSE (summary)")
    bullets(
        doc,
        [
            "Copyright remains with the Licensor (fill legal name in LICENSE before sale).",
            "No production use, copying, distribution, reverse engineering, or commercial exploitation except by the copyright holder until a signed paid license exists.",
            "Third-party npm licenses still apply to those components.",
            "After a valid agreement and full payment, the Licensee receives complete operational authority as defined in that agreement.",
            "Software is “AS IS” except warranties expressly stated in the signed agreement.",
        ],
    )
    h2(doc, "11.2 Software License Agreement — complete operational authority")
    p(
        doc,
        "Upon full payment and handover, Licensee may host, run, configure, modify, brand, and operate "
        "the Software for Licensee’s own business, without a Licensor kill-switch. Licensee owns all "
        "operational data and production credentials. Licensor shall not retain undisclosed backdoors.",
    )
    h3(doc, "Granted")
    bullets(
        doc,
        [
            "Perpetual, irrevocable (except material uncured breach), non-exclusive source license for Licensee’s own operations.",
            "Unlimited students/universities for Licensee’s business.",
            "Modify, fork, and integrate for internal operations; brand the running UI.",
            "Engage contractors solely for Licensee; keep backup copies.",
        ],
    )
    h3(doc, "Not granted (unless a separate addendum is signed)")
    bullets(
        doc,
        [
            "Copyright assignment / exclusive IP sale.",
            "Right to sell, sublicense, or publish the source as a competing product.",
            "Right to operate a multi-tenant white-label SaaS for unrelated consultancies.",
            "Removal of copyright notices from source (UI branding is allowed).",
        ],
    )
    h2(doc, "11.3 Commercial packages (from the proposal)")
    table(
        doc,
        ["Package", "When", "Ask (ex-GST)"],
        [
            ["A — License only", "Technical buyer, minimal config", "₹12–18 lakh"],
            ["B — Recommended", "Standard consultancy operations", "₹27 lakh (band ₹22–32 lakh)"],
            ["C — Enterprise", "Training, SOP, longer support", "₹35–55 lakh"],
        ],
    )
    p(
        doc,
        "Default Package B example: ₹27,00,000 + GST @ 18% (₹4,86,000) = ₹31,86,000 payable. "
        "Payment split 40% signing / 40% staging UAT / 20% go-live + handover. Optional AMC "
        "15–20% of license per year (round ask ₹5,00,000 ex-GST). Hosting (Vercel + Atlas) is "
        "typically ₹3,000–₹8,000 / month on Licensee accounts.",
    )
    p(
        doc,
        "Until the license fee is paid in full, any delivery is a limited evaluation / implementation "
        "license and may be withdrawn if payment stays overdue more than 15 days after reminder.",
        italic=True,
    )
    h2(doc, "11.4 Warranty and AMC")
    bullets(
        doc,
        [
            "Package A: 30 days critical bug fix. Package B: 60 days. Package C: 3–6 months included as specified.",
            "Critical defect: core fee, auth, or data-integrity failure when used as documented.",
            "Not covered: Licensee modifications, third-party outages, unsupported import formats, future university circulars not yet coded.",
            "AMC (if purchased): bug fixes, security patches, dependency updates, business-hours email support. Access to production only as Licensee authorises.",
        ],
    )
    h2(doc, "11.5 Liability (agreement summary)")
    p(
        doc,
        "No indirect or consequential damages to the extent permitted by law. Licensor’s total "
        "liability is capped at the license fee paid in the prior 12 months (or the one-time fee), "
        "except fraud, wilful misconduct, or confidentiality breach. Licensee is responsible for "
        "statutory fee rules, university contracts, and operational decisions.",
    )
    h2(doc, "11.6 Handover checklist (Schedule C)")
    bullets(
        doc,
        [
            "Source repository or archive delivered.",
            "Production and staging URLs documented.",
            "Hosting, DNS, and database in Licensee’s name (or dated transfer plan).",
            "Super Admin issued to Licensee; Licensor privileged access revoked or listed.",
            "Secrets transferred; Licensor copies destroyed except as authorised.",
            "Admin walkthrough completed; import/fee configuration as agreed.",
            "Backup/restore confirmed as Licensee’s duty unless AMC says otherwise.",
            "No kill-switch or remote license server in the delivered build.",
            "Warranty end date written on the signed schedule.",
        ],
        numbered=True,
    )
    p(
        doc,
        "Fill Licensor/Licensee legal names, GSTIN, courts, and package on the agreement cover "
        "sheet before signature. Have counsel and a CA review. The signed agreement prevails over "
        "this manual and over the commercial proposal if they conflict.",
        italic=True,
    )


def section_appendix(doc):
    h1(doc, "12. Appendix")
    h2(doc, "12.1 Key repository paths")
    table(
        doc,
        ["Path", "Contents"],
        [
            ["src/", "React SPA: pages, components, hooks, utils"],
            ["server/", "Express API, fee engine, auth, import, tests"],
            ["api/", "Vercel serverless entry"],
            ["docs/", "DEPLOY.md, license agreement, commercial proposal, this manual"],
            ["LICENSE", "Proprietary SPDX notice"],
            ["scripts/", "Import, seed, reconcile, documentation generator"],
            ["vercel.json", "Production rewrites"],
        ],
    )
    h2(doc, "12.2 Main URLs (local)")
    table(
        doc,
        ["URL", "Screen"],
        [
            ["http://localhost:5173/login", "Sign in"],
            ["http://localhost:5173/admin", "Admin dashboard"],
            ["http://localhost:5173/admin/students", "Students + import"],
            ["http://localhost:5173/admin/students/add", "Add student + import"],
            ["http://localhost:5173/admin/reports", "Reports including Master Student Data"],
            ["http://localhost:5173/super-admin", "Super Admin"],
            ["http://localhost:4000/api/health", "API health"],
        ],
    )
    h2(doc, "12.3 Glossary")
    table(
        doc,
        ["Term", "Meaning"],
        [
            ["SDM ID", "Student identity, stored as rus-sdm-…"],
            ["Fixed / Total Due", "Amount the student is billed"],
            ["Received / Paid", "Amount collected (ledger sum when present)"],
            ["Pending", "Fixed − Received; negative = excess"],
            ["Excess", "Overpayment credit"],
            ["Overdue", "Upcoming year catalogue fee after 10 August, not old arrears"],
            ["Session", "Six-year admission batch"],
            ["Retain By / Office", "Who held the money (university vs remittance / office)"],
            ["Passout", "Graduated / 6th year complete"],
            ["Handover", "Moment Licensee takes full operational control"],
        ],
    )
    h2(doc, "12.4 Document history")
    table(
        doc,
        ["Version", "Date", "Notes"],
        [
            ["1.0", date.today().strftime("%d %B %Y"), "Complete product, technical, operations, and license manual at near-completion of UFMP 2.0"],
        ],
    )
    p(
        doc,
        "— End of UFMP Complete Product Documentation —",
        bold=True,
        center=True,
        color=NAVY,
    )


def add_header_footer(doc: Document) -> None:
    for section in doc.sections:
        section.top_margin = Inches(0.9)
        section.bottom_margin = Inches(0.85)
        section.left_margin = Inches(1.0)
        section.right_margin = Inches(1.0)
        header = section.header
        header.is_linked_to_previous = False
        hp = header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        run = hp.add_run("UFMP / FeeFlow  ·  Proprietary  ·  Complete Product Documentation")
        set_run(run, size=8, color=MUTED)
        footer = section.footer
        footer.is_linked_to_previous = False
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = fp.add_run("Confidential — licensed software  ·  Page ")
        set_run(run, size=8, color=MUTED)
        add_page_number(fp)


def main() -> None:
    doc = Document()
    setup_styles(doc)
    cover(doc)
    section_intro(doc)
    section_overview(doc)
    section_features(doc)
    section_stack(doc)
    section_architecture(doc)
    section_calc(doc)
    section_security(doc)
    section_limits(doc)
    section_setup(doc)
    section_usage(doc)
    section_license(doc)
    section_appendix(doc)
    add_header_footer(doc)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc.save(OUT)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    main()
