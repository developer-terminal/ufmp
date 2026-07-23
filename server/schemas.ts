import { z } from 'zod'

export const feeUpdateBodySchema = z.object({
  sdmId: z.string().optional(),
  academicFee: z.coerce.number().min(0).optional(),
  hostelFee: z.coerce.number().min(0).optional(),
  messCharges: z.coerce.number().min(0).optional(),
  totalFee: z.coerce.number().optional(),
  paidFee: z.coerce.number().optional(),
  currency: z.enum(['USD', 'INR', 'RUB']).optional(),
  paymentStatus: z.enum(['paid', 'pending', 'partial', 'overdue']).optional(),
  remark: z.string().optional(),
  remarks: z.string().optional(),
  exchangeRate: z.coerce.number().positive().optional(),
  paymentHistory: z.array(z.record(z.string(), z.unknown())).optional(),
  installments: z.array(z.record(z.string(), z.unknown())).optional(),
  adminName: z.string().optional(),
  adminEmail: z.string().email().optional().or(z.literal('')),
})

export const loginBodySchema = z.object({
  identifier: z.string().min(2),
  password: z.string().min(1),
})

export const studentBodySchema = z.object({
  name: z.string().min(1).optional(),
  sdmId: z.string().min(1).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional(),
  session: z.string().optional(),
  sessionId: z.string().optional(),
  university: z.string().optional(),
  universityId: z.string().optional(),
  course: z.string().optional(),
  academicFee: z.coerce.number().min(0).optional(),
  hostelFee: z.coerce.number().min(0).optional(),
  messCharges: z.coerce.number().min(0).optional(),
  otherCharges: z.coerce.number().min(0).optional(),
  status: z.string().optional(),
}).passthrough()
