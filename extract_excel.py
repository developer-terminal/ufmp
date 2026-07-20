import openpyxl, csv

wb = openpyxl.load_workbook('d:/2.0/MARI - 2nd to 6th Year (2).xlsx', data_only=True)
sheet = wb['Sheet1']

def safe(v):
    if v is None: return ''
    if isinstance(v, float) and v == int(v): return str(int(v))
    return str(v).strip()

def safe_num(v):
    if v is None: return ''
    try:
        f = float(v)
        if f == int(f): return str(int(f))
        return str(round(f, 2))
    except:
        return str(v).strip()

rows = []
skipped = 0
for r in range(4, sheet.max_row + 1):
    name = sheet.cell(r, 7).value
    if not name or str(name).strip() == '':
        skipped += 1
        continue

    # Normalize year label
    course_raw = safe(sheet.cell(r, 3).value).strip().lower()
    if '6th' in course_raw or '6year' in course_raw.replace(' ', ''):
        year_label = '6th Year'
    elif '5th' in course_raw or '5year' in course_raw.replace(' ', ''):
        year_label = '5th Year'
    else:
        year_label = safe(sheet.cell(r, 3).value).strip()

    row = {
        'srNo': safe(sheet.cell(r, 1).value),
        'session': safe(sheet.cell(r, 2).value),
        'yearOfStudy': year_label,
        'branch': safe(sheet.cell(r, 4).value),
        'counsellor': safe(sheet.cell(r, 5).value),
        'contact': safe(sheet.cell(r, 6).value),
        'studentName': str(name).strip(),
        'admissionType': safe(sheet.cell(r, 8).value),
        'sdmId': safe(sheet.cell(r, 9).value),
        'mode': safe(sheet.cell(r, 10).value),
        'currency': safe(sheet.cell(r, 11).value),
        # 2022-23
        'y2223_tuitionFixed': safe_num(sheet.cell(r, 39).value),
        'y2223_tuitionReceived': safe_num(sheet.cell(r, 40).value),
        'y2223_tuitionPending': safe_num(sheet.cell(r, 41).value),
        'y2223_hostelFixed': safe_num(sheet.cell(r, 42).value),
        'y2223_hostelReceived': safe_num(sheet.cell(r, 43).value),
        'y2223_hostelPending': safe_num(sheet.cell(r, 44).value),
        'y2223_messFixed': safe_num(sheet.cell(r, 45).value),
        'y2223_messReceived': safe_num(sheet.cell(r, 46).value),
        'y2223_messPending': safe_num(sheet.cell(r, 47).value),
        'y2223_refund': safe_num(sheet.cell(r, 48).value),
        # 2023-24
        'y2324_tuitionFixed': safe_num(sheet.cell(r, 49).value),
        'y2324_tuitionReceived': safe_num(sheet.cell(r, 50).value),
        'y2324_tuitionPending': safe_num(sheet.cell(r, 51).value),
        'y2324_messFixed': safe_num(sheet.cell(r, 52).value),
        'y2324_messReceived': safe_num(sheet.cell(r, 53).value),
        'y2324_messPending': safe_num(sheet.cell(r, 54).value),
        'y2324_combined_fixed': safe_num(sheet.cell(r, 55).value),
        'y2324_combined_received': safe_num(sheet.cell(r, 56).value),
        'y2324_combined_pending': safe_num(sheet.cell(r, 57).value),
        # 2024-25 (BF=58, BG=59, BH=60)
        'y2425_tuitionFixed': safe_num(sheet.cell(r, 58).value),
        'y2425_tuitionReceived': safe_num(sheet.cell(r, 59).value),
        'y2425_tuitionPending': safe_num(sheet.cell(r, 60).value),
        # 2024-25 combined (BI=61, BJ=62, BK=63)
        'y2425_combined_fixed': safe_num(sheet.cell(r, 61).value),
        'y2425_combined_received': safe_num(sheet.cell(r, 62).value),
        'y2425_combined_pending': safe_num(sheet.cell(r, 63).value),
        # 2025-26 (BL=64, BM=65, BN=66)
        'y2526_tuitionFixed': safe_num(sheet.cell(r, 64).value),
        'y2526_tuitionReceived': safe_num(sheet.cell(r, 65).value),
        'y2526_tuitionPending': safe_num(sheet.cell(r, 66).value),
        # 2025-26 combined (BO=67, BP=68, BQ=69)
        'y2526_combined_fixed': safe_num(sheet.cell(r, 67).value),
        'y2526_combined_received': safe_num(sheet.cell(r, 68).value),
        'y2526_combined_pending': safe_num(sheet.cell(r, 69).value),
        # Installments 1-7
        'inst1_date': safe(sheet.cell(r, 70).value),
        'inst1_rate': safe_num(sheet.cell(r, 71).value),
        'inst1_amount': safe_num(sheet.cell(r, 72).value),
        'inst1_mode': safe(sheet.cell(r, 73).value),
        'inst1_retainBy': safe(sheet.cell(r, 74).value),
        'inst2_date': safe(sheet.cell(r, 75).value),
        'inst2_rate': safe_num(sheet.cell(r, 76).value),
        'inst2_amount': safe_num(sheet.cell(r, 77).value),
        'inst2_mode': safe(sheet.cell(r, 78).value),
        'inst2_retainBy': safe(sheet.cell(r, 79).value),
        'inst3_date': safe(sheet.cell(r, 80).value),
        'inst3_rate': safe_num(sheet.cell(r, 81).value),
        'inst3_amount': safe_num(sheet.cell(r, 82).value),
        'inst3_mode': safe(sheet.cell(r, 83).value),
        'inst3_retainBy': safe(sheet.cell(r, 84).value),
        'inst4_date': safe(sheet.cell(r, 85).value),
        'inst4_rate': safe_num(sheet.cell(r, 86).value),
        'inst4_amount': safe_num(sheet.cell(r, 87).value),
        'inst4_mode': safe(sheet.cell(r, 88).value),
        'inst4_retainBy': safe(sheet.cell(r, 89).value),
        'inst5_date': safe(sheet.cell(r, 90).value),
        'inst5_rate': safe_num(sheet.cell(r, 91).value),
        'inst5_amount': safe_num(sheet.cell(r, 92).value),
        'inst5_mode': safe(sheet.cell(r, 93).value),
        'inst5_retainBy': safe(sheet.cell(r, 94).value),
        'inst6_date': safe(sheet.cell(r, 95).value),
        'inst6_rate': safe_num(sheet.cell(r, 96).value),
        'inst6_amount': safe_num(sheet.cell(r, 97).value),
        'inst6_mode': safe(sheet.cell(r, 98).value),
        'inst6_retainBy': safe(sheet.cell(r, 99).value),
        'inst7_date': safe(sheet.cell(r, 100).value),
        'inst7_rate': safe_num(sheet.cell(r, 101).value),
        'inst7_amount': safe_num(sheet.cell(r, 102).value),
        'inst7_mode': safe(sheet.cell(r, 103).value),
        'inst7_retainBy': safe(sheet.cell(r, 104).value),
        'paidInUniv_1stSem': safe_num(sheet.cell(r, 105).value),
        'paidInUniv_2ndSem': safe_num(sheet.cell(r, 106).value),
        'status': safe(sheet.cell(r, 107).value),
        'remark': safe(sheet.cell(r, 108).value),
    }
    rows.append(row)

out_path = 'd:/2.0/University_Fees_2026-27.csv'
with open(out_path, 'w', newline='', encoding='utf-8') as f:
    if rows:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

print(f'Written {len(rows)} student records to CSV')
print(f'Skipped {skipped} empty rows')

# Verification
print()
print('=== VERIFICATION SAMPLES ===')
for row in rows:
    if 'TRISHA' in row['studentName'].upper():
        print(f"Name: {row['studentName']} | Year: {row['yearOfStudy']}")
        print(f"  2024-25: Fixed={row['y2425_tuitionFixed']}, Rec={row['y2425_tuitionReceived']}, Pnd={row['y2425_tuitionPending']}")
        print(f"  2025-26: Fixed={row['y2526_tuitionFixed']}, Rec={row['y2526_tuitionReceived']}, Pnd={row['y2526_tuitionPending']}")
        break

# Count by year
from collections import Counter
yr_counts = Counter(r['yearOfStudy'] for r in rows)
print()
print('Year-wise counts:', dict(sorted(yr_counts.items())))

# Totals check
total_fixed_2425 = sum(float(r['y2425_tuitionFixed']) for r in rows if r['y2425_tuitionFixed'])
total_rec_2425   = sum(float(r['y2425_tuitionReceived']) for r in rows if r['y2425_tuitionReceived'])
total_pnd_2425   = sum(float(r['y2425_tuitionPending']) for r in rows if r['y2425_tuitionPending'])
print(f"\n2024-25 Tuition Totals: Fixed=${total_fixed_2425:,.0f}, Received=${total_rec_2425:,.0f}, Pending=${total_pnd_2425:,.0f}")

total_fixed_2526 = sum(float(r['y2526_tuitionFixed']) for r in rows if r['y2526_tuitionFixed'])
total_rec_2526   = sum(float(r['y2526_tuitionReceived']) for r in rows if r['y2526_tuitionReceived'])
total_pnd_2526   = sum(float(r['y2526_tuitionPending']) for r in rows if r['y2526_tuitionPending'])
print(f"2025-26 Tuition Totals: Fixed=${total_fixed_2526:,.0f}, Received=${total_rec_2526:,.0f}, Pending=${total_pnd_2526:,.0f}")
