export const DEFAULT_EXCHANGE_RATE = 85.50

export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatCurrency(amount: number): string {
  return formatUSD(amount)
}

export function formatDualCurrency(usdAmount: number, rate = DEFAULT_EXCHANGE_RATE): string {
  const usd = formatUSD(usdAmount)
  const inr = formatINR(usdAmount * rate)
  return `${usd} (${inr})`
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date))
}

export function maskPassport(passport: string): string {
  if (passport.length <= 4) return '****'
  return '*'.repeat(passport.length - 4) + passport.slice(-4)
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}
