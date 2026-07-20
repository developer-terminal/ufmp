"""
Regenerate mari_students.json from Excel with CORRECT column mapping.

Fee columns (all in USD):
  2024-25 year fee: BF(58)=Fixed, BG(59)=Received, BH(60)=Pending
  2024-25 combined: BI(61)=Fixed, BJ(62)=Received, BK(63)=Pending
  2025-26 year fee: BL(64)=Fixed, BM(65)=Received, BN(66)=Pending
  2025-26 combined: BO(67)=Fixed, BP(68)=Received, BQ(69)=Pending

  For 'Per Year' students: use the per-year columns (BF-BH and BL-BN)
  For 'Package' students: use the combined columns (BI-BK and BO-BQ)

The 'academicFee' for the table display = the most recent year's Fixed fee
The 'paidFee' = sum of all installment amounts (already in USD from rate=1, or INR / rate)
The 'pendingFee' = the most recent year's Pending amount (USD)
The 'totalFee' = sum of all year Fixed fees
"""

import openpyxl, json, uuid
from datetime import datetime

wb = openpyxl.load_workbook('d:/2.0/MARI - 2nd to 6th Year (2).xlsx', data_only=True)
sheet = wb['Sheet1']

def n(v):
    """Safe number - returns 0 for None/empty"""
    if v is None: return 0
    try:
        return float(v) if float(v) != int(float(v)) else int(float(v))
    except: return 0

def s(v):
    """Safe string"""
    if v is None: return ''
    return str(v).strip()

def parse_date(v):
    """Parse date to ISO string"""
    if v is None: return None
    if isinstance(v, datetime): return v.strftime('%Y-%m-%d')
    try:
        d = datetime.strptime(str(v)[:10], '%Y-%m-%d')
        return d.strftime('%Y-%m-%d')
    except: return None

students = []
row_num = 0

for r in range(4, sheet.max_row + 1):
    name = sheet.cell(r, 7).value
    if not name or str(name).strip() == '':
        continue

    row_num += 1
    sdm_raw = s(sheet.cell(r, 9).value)  # SDM ID
    sdm_id = f"rus-sdm-{sdm_raw}" if sdm_raw and sdm_raw not in ['Not Found', 'not found', ''] else f"rus-sdm-msu-{row_num}"

    # Normalize year label
    course_raw = s(sheet.cell(r, 3).value).lower()
    if '6th' in course_raw or '6year' in course_raw.replace(' ', '') or '6t' in course_raw:
        year_label = '6th Year'
    elif '5th' in course_raw or '5year' in course_raw.replace(' ', ''):
        year_label = '5th Year'
    else:
        year_label = s(sheet.cell(r, 3).value).strip()

    mode = s(sheet.cell(r, 10).value)  # Package / Per Year

    # Per-year fees (USD)
    y2425_fixed   = n(sheet.cell(r, 58).value)  # BF
    y2425_received= n(sheet.cell(r, 59).value)  # BG
    y2425_pending = n(sheet.cell(r, 60).value)  # BH
    y2425_c_fixed  = n(sheet.cell(r, 61).value)  # BI combined
    y2425_c_received= n(sheet.cell(r, 62).value)  # BJ
    y2425_c_pending = n(sheet.cell(r, 63).value)  # BK

    y2526_fixed   = n(sheet.cell(r, 64).value)  # BL
    y2526_received= n(sheet.cell(r, 65).value)  # BM
    y2526_pending = n(sheet.cell(r, 66).value)  # BN
    y2526_c_fixed  = n(sheet.cell(r, 67).value)  # BO combined
    y2526_c_received= n(sheet.cell(r, 68).value)  # BP
    y2526_c_pending = n(sheet.cell(r, 69).value)  # BQ

    # Previous years
    y2223_tuition = n(sheet.cell(r, 39).value)
    y2324_tuition = n(sheet.cell(r, 49).value) or n(sheet.cell(r, 55).value)

    # Build installments from actual payment data
    installments = []
    total_paid_usd = 0
    for inst_no in range(1, 8):
        base = 70 + (inst_no - 1) * 5  # BR=70, BW=75, CB=80, CG=85, CL=90, CQ=95, CV=100
        date_val = parse_date(sheet.cell(r, base).value)
        rate = n(sheet.cell(r, base + 1).value)
        amount_inr = n(sheet.cell(r, base + 2).value)
        inst_mode = s(sheet.cell(r, base + 3).value)
        retain_by = s(sheet.cell(r, base + 4).value)

        if date_val or amount_inr:
            # Convert to USD if rate > 1, otherwise amount is already in USD
            amount_usd = round(amount_inr / rate, 2) if rate and rate > 1 else amount_inr
            total_paid_usd += amount_usd
            installments.append({
                'installmentNo': inst_no,
                'date': date_val or '',
                'rate': rate,
                'amount': amount_inr,  # Keep in INR as stored in Excel
                'amountUsd': round(amount_usd, 2),
                'mode': inst_mode,
                'retainBy': retain_by,
            })

    # Determine current year's fee values for display
    # Most recent active year is 2025-26; if empty fall back to 2024-25
    if y2526_fixed:
        current_fixed = y2526_c_fixed if y2526_c_fixed else y2526_fixed
        current_received = y2526_c_received if y2526_c_fixed else y2526_received
        current_pending = y2526_c_pending if y2526_c_fixed else y2526_pending
    else:
        current_fixed = y2425_c_fixed if y2425_c_fixed else y2425_fixed
        current_received = y2425_c_received if y2425_c_fixed else y2425_received
        current_pending = y2425_c_pending if y2425_c_fixed else y2425_pending

    # Total fee = sum of all year fixed fees (prior + current)
    total_fee = y2223_tuition + y2324_tuition + (y2425_c_fixed or y2425_fixed) + (y2526_c_fixed or y2526_fixed)
    if total_fee == 0:
        total_fee = current_fixed  # fallback

    # Total paid = sum of installments in USD
    paid_fee = round(current_received, 2)
    pending_fee = round(current_pending, 2)

    # Payment status
    if pending_fee <= 0:
        payment_status = 'paid'
    elif paid_fee > 0:
        payment_status = 'partial'
    else:
        payment_status = 'pending'

    # Year fees for detailed view
    year_fees = []
    if y2223_tuition:
        year_fees.append({'academicYear': '2022-23', 'tuitionFixed': y2223_tuition, 'tuitionReceived': n(sheet.cell(r, 40).value), 'tuitionPending': n(sheet.cell(r, 41).value), 'hostelFixed': n(sheet.cell(r, 42).value), 'hostelReceived': n(sheet.cell(r, 43).value), 'hostelPending': n(sheet.cell(r, 44).value), 'messFixed': n(sheet.cell(r, 45).value), 'messReceived': n(sheet.cell(r, 46).value), 'messPending': n(sheet.cell(r, 47).value), 'refund': n(sheet.cell(r, 48).value)})
    if y2324_tuition:
        year_fees.append({'academicYear': '2023-24', 'tuitionFixed': n(sheet.cell(r, 49).value), 'tuitionReceived': n(sheet.cell(r, 50).value), 'tuitionPending': n(sheet.cell(r, 51).value), 'combinedFixed': n(sheet.cell(r, 55).value), 'combinedReceived': n(sheet.cell(r, 56).value), 'combinedPending': n(sheet.cell(r, 57).value), 'messFixed': n(sheet.cell(r, 52).value), 'messReceived': n(sheet.cell(r, 53).value), 'messPending': n(sheet.cell(r, 54).value)})
    if y2425_fixed or y2425_c_fixed:
        year_fees.append({'academicYear': '2024-25', 'tuitionFixed': y2425_fixed, 'tuitionReceived': y2425_received, 'tuitionPending': y2425_pending, 'combinedFixed': y2425_c_fixed, 'combinedReceived': y2425_c_received, 'combinedPending': y2425_c_pending})
    if y2526_fixed or y2526_c_fixed:
        year_fees.append({'academicYear': '2025-26', 'tuitionFixed': y2526_fixed, 'tuitionReceived': y2526_received, 'tuitionPending': y2526_pending, 'combinedFixed': y2526_c_fixed, 'combinedReceived': y2526_c_received, 'combinedPending': y2526_c_pending})

    student = {
        'id': f'student-mari-{row_num}',
        'sdmId': sdm_id,
        'name': str(name).strip(),
        'email': f'{sdm_raw or row_num}@ruseducation.in',
        'phone': s(sheet.cell(r, 6).value),
        'passportNumber': '',
        'university': 'Mari State University',
        'universityId': 'mari-state-university',
        'course': year_label,
        'session': s(sheet.cell(r, 2).value),
        'sessionId': '2026-27',
        'admissionType': s(sheet.cell(r, 8).value) or 'Fresh',
        'packageType': mode,
        'address': '',
        'adminId': 'admin-1',
        # Fee values for table display (USD)
        'academicFee': current_fixed,
        'hostelFee': 0,
        'otherCharges': 0,
        'scholarship': 0,
        'discount': 0,
        'fine': 0,
        'totalFee': current_fixed,  # current year's total fixed
        'paidFee': paid_fee,
        'pendingFee': max(0, pending_fee),  # don't show negative pending
        'paymentStatus': payment_status,
        'nextDueDate': '2026-09-01T00:00:00Z',
        'guardianName': '',
        'guardianPhone': '',
        'guardianRelation': 'Father',
        'status': s(sheet.cell(r, 107).value) or 'Studying',
        # Extended fields from Excel
        'branch': s(sheet.cell(r, 4).value),
        'branchName': s(sheet.cell(r, 4).value),
        'counsellor': s(sheet.cell(r, 5).value),
        'currency': s(sheet.cell(r, 11).value) or 'USD',
        'srNo': s(sheet.cell(r, 1).value),
        'paidInUniversity': {
            '1stSem': n(sheet.cell(r, 105).value),
            '2ndSem': n(sheet.cell(r, 106).value),
        },
        'remark': s(sheet.cell(r, 108).value),
        'yearFees': year_fees,
        'feeRecords': [],
        'paymentHistory': installments,  # installments as payment history
    }
    students.append(student)

# Write to JSON
out_path = 'd:/2.0/src/data/mari_students.json'
with open(out_path, 'w', encoding='utf-8') as f:
    json.dump(students, f, ensure_ascii=False, indent=2)

print(f'Written {len(students)} students to mari_students.json')

# Verification
print()
print('=== VERIFICATION ===')
for st in students:
    if 'TRISHA' in st['name']:
        print(f"TRISHA: academicFee=${st['academicFee']}, paidFee=${st['paidFee']}, pendingFee=${st['pendingFee']}, status={st['paymentStatus']}")
        print(f"  yearFees: {json.dumps(st['yearFees'], indent=4)}")
        break

# Count by year
from collections import Counter
yr_counts = Counter(st['course'] for st in students)
print()
print('Year-wise:', dict(sorted(yr_counts.items())))

# Fee totals
total_academic = sum(st['academicFee'] for st in students)
total_paid = sum(st['paidFee'] for st in students)
total_pending = sum(st['pendingFee'] for st in students)
print(f"\nTotals: AcademicFee=${total_academic:,.0f}, Paid=${total_paid:,.0f}, Pending=${total_pending:,.0f}")

# Status distribution
status_counts = Counter(st['paymentStatus'] for st in students)
print('Payment Status:', dict(status_counts))
