import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '@/utils/money'

const compact = (currency) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 })

function ChartTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-sm">
      <p className="text-ink-muted">{point.label}</p>
      <p className="font-semibold text-ink tabular-nums">{formatMoney(point.amountPaise, currency)}</p>
    </div>
  )
}

/**
 * Monthly spending (spec §5.2): one series, one hue, one axis, recessive grid,
 * a tooltip on hover or tap. The same numbers are in a table for screen
 * readers. Loaded lazily (Recharts is large). data: monthlySeries(...)
 */
export default function MonthlyChart({ data, currency }) {
  const fmt = compact(currency)
  const rows = data.map((d) => ({ ...d, amount: d.amountPaise / 100 }))
  return (
    <figure>
      <div className="h-56 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: 'var(--color-line)' }}
              tick={{ fill: 'var(--color-ink-muted)', fontSize: 11 }}
              interval="preserveStartEnd"
              minTickGap={8}
            />
            <YAxis
              width={56}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--color-ink-muted)', fontSize: 11 }}
              tickFormatter={(value) => fmt.format(value)}
              allowDecimals={false}
            />
            <Tooltip cursor={{ fill: 'var(--color-canvas)' }} content={<ChartTooltip currency={currency} />} />
            <Bar dataKey="amount" fill="var(--color-brand-strong)" radius={[4, 4, 0, 0]} maxBarSize={32} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Your spending by month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}>
              <td>{d.label}</td>
              <td>{formatMoney(d.amountPaise, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
