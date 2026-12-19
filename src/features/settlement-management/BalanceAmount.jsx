import { cn } from '@/utils/cn'
import { formatMoney } from '@/utils/money'
import { balanceTone } from './settlementRules'

const TONES = { receive: 'text-receive', pay: 'text-pay', muted: 'text-ink-muted' }

/**
 * A signed balance: "+₹4,000.00" in green, "−₹1,000.00" in red, "Settled".
 * The sign and the optional label carry the meaning, not only the colour.
 */
export function BalanceAmount({ paise, currency = 'INR', showLabel = false, className }) {
  const { tone, label } = balanceTone(paise)
  const text = paise === 0 ? 'Settled' : `${paise > 0 ? '+' : '−'}${formatMoney(Math.abs(paise), currency)}`
  return (
    <span className={cn('font-semibold tabular-nums', TONES[tone], className)}>
      {showLabel && paise !== 0 && <span className="mr-1 text-xs font-medium text-ink-muted">{label}</span>}
      {text}
    </span>
  )
}
