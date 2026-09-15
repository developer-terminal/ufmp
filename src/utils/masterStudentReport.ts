import type { PaymentHistoryItem, Student } from '@/types'
import { convertToUsd } from '@/utils/currencyConversion'
import { formatStudentAmount } from '@/utils/format'
import { feeSplitUsd } from '@/utils/feeAddOns'

export type MasterInstallment = {
  no: number
  amountLabel: string
  rateLabel: string
  mode: string
}

export type MasterStudentRow = {
  id: string
  name: string
  sdmId: string
  university: string
  session: string
  feeType: 'Yearly' | 'Package'
  installments: MasterInstallment[]
  installmentCount: number
  fixedFeeUsd: number
  pendingFeeUsd: number
  paidFeeUsd: number
  messDueUsd: number
  messReceivedUsd: number
  messPendingUsd: number
  otacDueUsd: number
  otacReceivedUsd: number
  otacPendingUsd: number
  paymentMode: string
  retainBy: string
}

function isPackageFee(student: Pick<Student, 'packageType' | 'feeMode'>): boolean {
  const raw = String(student.packageType || student.feeMode || '').toLowerCase().trim()
  return raw.includes('one') || raw === 'package'
}

function ledgerItems(student: Student): PaymentHistoryItem[] {
  const raw = student.paymentHistory?.length
    ? student.paymentHistory
    : (student as Student & { installments?: PaymentHistoryItem[] }).installments
  return Array.isArray(raw) ? raw : []
}

function installmentNumber(item: PaymentHistoryItem, index: number): number {
  const no = Number(item.installmentNo || item.installmentNumber || 0)
  return no > 0 ? no : index + 1
}

function installmentAmountUsd(item: PaymentHistoryItem, currency?: string): number {
  if (item.amountUsd != null && Number.isFinite(Number(item.amountUsd))) {
    return Number(item.amountUsd)
  }
  const rate = installmentRate(item)
  const inr = Number(item.inrAmount || 0)
  if (rate > 0 && inr > 0) {
    return Math.round((inr / rate) * 100) / 100
  }
  return convertToUsd(Number(item.amount || 0), currency)
}

function installmentRate(item: PaymentHistoryItem): number {
  const rate = Number(item.rate || item.exchangeRate || 0)
  return Number.isFinite(rate) && rate > 0 ? rate : 0
}

export function studentFeeTypeLabel(student: Pick<Student, 'packageType' | 'feeMode'>): 'Yearly' | 'Package' {
  return isPackageFee(student) ? 'Package' : 'Yearly'
}

export function buildMasterStudentRows(students: Student[]): MasterStudentRow[] {
  return students
    .map((student) => {
      const items = [...ledgerItems(student)]
        .filter((item) => String(item.status || 'success').toLowerCase() !== 'failed')
        .sort((a, b) => {
          const na = Number(a.installmentNo || a.installmentNumber || 0)
          const nb = Number(b.installmentNo || b.installmentNumber || 0)
          if (na && nb && na !== nb) return na - nb
          return String(a.date || '').localeCompare(String(b.date || ''))
        })

      const byNo = new Map<number, PaymentHistoryItem>()
      items.forEach((item, index) => {
        byNo.set(installmentNumber(item, index), item)
      })

      const installments: MasterInstallment[] = Array.from(byNo.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([no, item]) => {
          const rate = installmentRate(item)
          return {
            no,
            amountLabel: formatStudentAmount(installmentAmountUsd(item, student.currency), 'USD'),
            rateLabel: rate > 0 ? String(rate) : '—',
            mode: String(item.mode || '—'),
          }
        })

      const modes = [...new Set(installments.map((row) => row.mode).filter((mode) => mode && mode !== '—'))]
      const retainSeen = new Set<string>()
      const retainOffices: string[] = []
      for (const item of byNo.values()) {
        const office = String(item.retainBy || '').trim()
        if (!office) continue
        const key = office.toLowerCase()
        if (retainSeen.has(key)) continue
        retainSeen.add(key)
        retainOffices.push(office)
      }

      const split = feeSplitUsd(student)

      return {
        id: student.id,
        name: student.name || '—',
        sdmId: student.sdmId || '—',
        university: student.university || 'Unknown',
        session: student.session || '—',
        feeType: studentFeeTypeLabel(student),
        installments,
        installmentCount: installments.length,
        fixedFeeUsd: convertToUsd(Number(student.totalFee || 0), student.currency),
        pendingFeeUsd: convertToUsd(Math.max(0, Number(student.pendingFee || 0)), student.currency),
        paidFeeUsd: convertToUsd(Math.abs(Number(student.paidFee || 0)), student.currency),
        messDueUsd: split.messDueUsd,
        messReceivedUsd: split.messReceivedUsd,
        messPendingUsd: Math.max(0, split.messPendingUsd),
        otacDueUsd: split.otacDueUsd,
        otacReceivedUsd: split.otacReceivedUsd,
        otacPendingUsd: Math.max(0, split.otacPendingUsd),
        paymentMode: modes.join(', ') || '—',
        retainBy: retainOffices.join(', ') || '—',
      }
    })
    .sort((a, b) => {
      const byUni = a.university.localeCompare(b.university, 'en', { sensitivity: 'base' })
      if (byUni !== 0) return byUni
      const bySession = b.session.localeCompare(a.session)
      if (bySession !== 0) return bySession
      return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
    })
}

export function masterStudentMaxInstallments(rows: MasterStudentRow[]): number {
  return rows.reduce((max, row) => {
    const last = row.installments[row.installments.length - 1]?.no || 0
    return Math.max(max, last, row.installmentCount)
  }, 0)
}

export function masterStudentHeaders(maxInst: number): string[] {
  const installmentHeaders: string[] = []
  for (let i = 1; i <= maxInst; i += 1) {
    installmentHeaders.push(
      `Instalment ${i} Amount`,
      `Instalment ${i} Conversion Rate`,
      `Instalment ${i} Mode`,
    )
  }
  return [
    'Student Name',
    'Student SDM ID',
    'University',
    'Session',
    'Fee Type (Yearly/Package)',
    'Fixed Fees',
    'Pending Fees',
    'Paid Fees',
    'Mess Due',
    'Mess Received',
    'Mess Pending',
    'OTAC Due',
    'OTAC Received',
    'OTAC Pending',
    'Payment Mode',
    'Retain By / Office',
    'Instalment Count',
    ...installmentHeaders,
  ]
}

export function masterStudentExportRow(row: MasterStudentRow, maxInst: number): Array<string | number> {
  const byNo = new Map(row.installments.map((item) => [item.no, item]))
  const installmentCells: Array<string | number> = []
  for (let i = 1; i <= maxInst; i += 1) {
    const item = byNo.get(i)
    installmentCells.push(
      item?.amountLabel || '',
      item?.rateLabel && item.rateLabel !== '—' ? item.rateLabel : '',
      item?.mode && item.mode !== '—' ? item.mode : '',
    )
  }
  return [
    row.name,
    row.sdmId,
    row.university,
    row.session,
    row.feeType,
    formatStudentAmount(row.fixedFeeUsd, 'USD'),
    formatStudentAmount(row.pendingFeeUsd, 'USD'),
    formatStudentAmount(row.paidFeeUsd, 'USD'),
    formatStudentAmount(row.messDueUsd, 'USD'),
    formatStudentAmount(row.messReceivedUsd, 'USD'),
    formatStudentAmount(row.messPendingUsd, 'USD'),
    formatStudentAmount(row.otacDueUsd, 'USD'),
    formatStudentAmount(row.otacReceivedUsd, 'USD'),
    formatStudentAmount(row.otacPendingUsd, 'USD'),
    row.paymentMode,
    row.retainBy,
    row.installmentCount,
    ...installmentCells,
  ]
}
