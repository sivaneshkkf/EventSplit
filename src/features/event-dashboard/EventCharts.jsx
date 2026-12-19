import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '@/utils/money'

/*
 * The event dashboard's three charts (loaded lazily: Recharts is large).
 * Every chart has a text legend or table with the same numbers, so colour is
 * never the only way to read it. Colours are the theme's tokens.
 */

const CATEGORY_COLOURS = [
  'var(--color-brand-strong)',
  'var(--color-accent)',
  'var(--color-receive)',
  'var(--color-pending)',
  'var(--color-ink-muted)',
]
const OTHER_COLOUR = '#cbd5e1'
const MAX_SLICES = 5

const compact = (currency) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 })

function MoneyTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-sm">
      <p className="text-ink-muted">{point.name}</p>
      <p className="font-semibold text-ink tabular-nums">
        {point.amountPaise === undefined ? point.value : formatMoney(point.amountPaise, currency)}
      </p>
    </div>
  )
}

/** Expected vs received vs pending (collectionSummary). */
export function CollectionOverviewChart({ summary, currency }) {
  const fmt = compact(currency)
  const rows = [
    { name: 'Expected', amountPaise: summary.expectedPaise, fill: 'var(--color-brand-strong)' },
    { name: 'Received', amountPaise: summary.receivedPaise, fill: 'var(--color-receive)' },
    { name: 'Pending', amountPaise: summary.remainingPaise, fill: 'var(--color-pending)' },
  ].map((r) => ({ ...r, amount: r.amountPaise / 100 }))
  return (
    <figure>
      <div className="h-52 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis
              dataKey="name"
              tickLine={false}
              axisLine={{ stroke: 'var(--color-line)' }}
              tick={{ fill: 'var(--color-ink-muted)', fontSize: 12 }}
            />
            <YAxis
              width={56}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--color-ink-muted)', fontSize: 11 }}
              tickFormatter={(value) => fmt.format(value)}
              allowDecimals={false}
            />
            <Tooltip cursor={{ fill: 'var(--color-canvas)' }} content={<MoneyTooltip currency={currency} />} />
            <Bar dataKey="amount" radius={[4, 4, 0, 0]} maxBarSize={48}>
              {rows.map((r) => (
                <Cell key={r.name} fill={r.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 grid grid-cols-3 gap-2 text-center text-xs text-ink-muted">
        {rows.map((r) => (
          <span key={r.name} className="min-w-0">
            <span className="block">{r.name}</span>
            <span className="block truncate text-sm font-semibold text-ink tabular-nums">
              {formatMoney(r.amountPaise, currency)}
            </span>
          </span>
        ))}
      </figcaption>
    </figure>
  )
}

function Donut({ rows, label, centre }) {
  return (
    <div className="relative mx-auto size-40 shrink-0" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={rows}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="100%"
            paddingAngle={rows.length > 1 ? 2 : 0}
            stroke="none"
            isAnimationActive={false}
          >
            {rows.map((r) => (
              <Cell key={r.name} fill={r.fill} />
            ))}
          </Pie>
          <Tooltip content={<MoneyTooltip currency={centre?.currency} />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xs text-ink-muted">{label}</span>
        <span className="max-w-24 truncate text-sm font-semibold text-ink tabular-nums">{centre?.text}</span>
      </div>
    </div>
  )
}

function Legend({ rows, caption }) {
  return (
    <table className="w-full min-w-0 text-sm">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name}>
            <th scope="row" className="py-1 pr-2 text-left font-normal text-ink">
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.fill }} aria-hidden="true" />
                <span className="truncate">{r.name}</span>
              </span>
            </th>
            <td className="py-1 text-right whitespace-nowrap text-ink tabular-nums">{r.display}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Approved expenses by category: the five largest, the rest as "Other". categories: buildEventReport().categories */
export function ExpenseBreakdownChart({ categories, totalPaise, currency }) {
  const top = categories.slice(0, MAX_SLICES)
  const rest = categories.slice(MAX_SLICES)
  const rows = top.map((c, i) => ({ name: c.name, amountPaise: c.amountPaise, fill: CATEGORY_COLOURS[i] }))
  if (rest.length) {
    rows.push({ name: 'Other', amountPaise: rest.reduce((sum, c) => sum + c.amountPaise, 0), fill: OTHER_COLOUR })
  }
  const data = rows.map((r) => ({
    ...r,
    value: r.amountPaise,
    display: `${formatMoney(r.amountPaise, currency)} · ${totalPaise ? Math.round((r.amountPaise / totalPaise) * 100) : 0}%`,
  }))
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <Donut rows={data} label="Total" centre={{ text: formatMoney(totalPaise, currency), currency }} />
      <Legend rows={data} caption="Approved expenses by category" />
    </div>
  )
}

/** Participants by collection status (collectionSummary counts). */
export function CollectionStatusChart({ summary }) {
  const rows = [
    { name: 'Fully paid', value: summary.paidCount, fill: 'var(--color-receive)' },
    { name: 'Partially paid', value: summary.partialCount, fill: 'var(--color-pending)' },
    { name: 'Unpaid', value: summary.unpaidCount, fill: 'var(--color-pay)' },
  ]
  const people = rows.reduce((sum, r) => sum + r.value, 0)
  const data = rows.map((r) => ({ ...r, display: `${r.value} ${r.value === 1 ? 'person' : 'people'}` }))
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <Donut rows={data.filter((r) => r.value > 0)} label="People" centre={{ text: String(people) }} />
      <Legend rows={data} caption="Participants by collection status" />
    </div>
  )
}
