import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import type { ChartDataPoint } from '@/types'

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6', '#ec4899']

interface ChartCardProps {
  title: string
  description?: string
  children: React.ReactNode
  className?: string
  onCardClick?: () => void
}

function ChartCard({ title, description, children, className, onCardClick }: ChartCardProps) {
  return (
    <Card
      className={className}
      onClick={onCardClick}
      role={onCardClick ? 'button' : undefined}
      tabIndex={onCardClick ? 0 : undefined}
      onKeyDown={onCardClick ? (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onCardClick?.()
        }
      } : undefined}
    >
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

export function BarChartCard({ title, description, data, dataKey, xKey = 'name', color = '#6366f1', className, onCardClick }: {
  title: string; description?: string; data: ChartDataPoint[]; dataKey: string; xKey?: string; color?: string; className?: string; onCardClick?: () => void
}) {
  return (
    <ChartCard title={title} description={description} className={className} onCardClick={onCardClick}>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${(v / 100000).toFixed(0)}L`} />
          <Tooltip formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, '']} />
          <Bar dataKey={dataKey} fill={color} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function MultiBarChartCard({ title, description, data, bars, xKey = 'name', className, onCardClick }: {
  title: string; description?: string; data: ChartDataPoint[]; bars: { key: string; color: string; name: string }[]; xKey?: string; className?: string; onCardClick?: () => void
}) {
  return (
    <ChartCard title={title} description={description} className={className} onCardClick={onCardClick}>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} />
          <Tooltip />
          <Legend />
          {bars.map((b) => <Bar key={b.key} dataKey={b.key} fill={b.color} name={b.name} radius={[4, 4, 0, 0]} />)}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function LineChartCard({ title, description, data, lines, xKey = 'name', className, onCardClick }: {
  title: string; description?: string; data: ChartDataPoint[]; lines: { key: string; color: string; name: string }[]; xKey?: string; className?: string; onCardClick?: () => void
}) {
  return (
    <ChartCard title={title} description={description} className={className} onCardClick={onCardClick}>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} />
          <Tooltip />
          <Legend />
          {lines.map((l) => <Line key={l.key} type="monotone" dataKey={l.key} stroke={l.color} name={l.name} strokeWidth={2} dot={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function AreaChartCard({ title, description, data, dataKey, xKey = 'name', color = '#6366f1', className, onCardClick }: {
  title: string; description?: string; data: ChartDataPoint[]; dataKey: string; xKey?: string; color?: string; className?: string; onCardClick?: () => void
}) {
  return (
    <ChartCard title={title} description={description} className={className} onCardClick={onCardClick}>
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={data}>
          <defs>
            <linearGradient id={`gradient-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.3} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} />
          <Tooltip />
          <Area type="monotone" dataKey={dataKey} stroke={color} fill={`url(#gradient-${dataKey})`} strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function PieChartCard({ title, description, data, className, onCardClick }: {
  title: string; description?: string; data: ChartDataPoint[]; className?: string; onCardClick?: () => void
}) {
  return (
    <ChartCard title={title} description={description} className={className} onCardClick={onCardClick}>
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie data={data} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value" label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}>
            {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function DonutChartCard({ title, description, data, centerLabel, centerValue, className, onCardClick }: {
  title: string; description?: string; data: ChartDataPoint[]; centerLabel?: string; centerValue?: string; className?: string; onCardClick?: () => void
}) {
  return (
    <ChartCard title={title} description={description} className={className} onCardClick={onCardClick}>
      <div className="relative">
        <ResponsiveContainer width="100%" height={280}>
          <PieChart>
            <Pie data={data} cx="50%" cy="50%" innerRadius={70} outerRadius={100} paddingAngle={2} dataKey="value">
              {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
        {centerLabel && centerValue && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <p className="text-xs text-muted-foreground">{centerLabel}</p>
            <p className="text-lg font-bold">{centerValue}</p>
          </div>
        )}
      </div>
    </ChartCard>
  )
}

export { COLORS }
