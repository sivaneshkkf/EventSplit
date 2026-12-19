/**
 * Money parsing and formatting: the first part of the EventSplit money engine
 * (the money-engine skill's reference). Amounts are handled as integer paise
 * (₹1 = 100) and never as floats. Splitting arrived in Phase 5; balances,
 * settlement suggestions and payment checks in Phase 6.
 *
 * The database computes equal, percentage and weighted shares itself with the
 * same rule (private.allocate_shares), so these functions are for previews and
 * validation before submit; the server's numbers are authoritative.
 */

export class MoneyError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'MoneyError'
    this.code = code
  }
}

const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

function assertInt(n, label) {
  if (!Number.isSafeInteger(n)) {
    throw new MoneyError('NOT_INTEGER', `${label} must be a whole number, got ${n}`)
  }
}

/** Parse a non-negative decimal (string or number) into an integer scaled by 10^decimals. */
export function toScaledInt(value, decimals) {
  const text = String(value).trim()
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text)
  if (!match) throw new MoneyError('INVALID_NUMBER', `Not a valid non-negative number: ${value}`)
  const whole = match[1]
  const fraction = match[2] ?? ''
  if (fraction.length > decimals) {
    throw new MoneyError('TOO_MANY_DECIMALS', `${value} has more than ${decimals} decimal places`)
  }
  const scaled = Number(whole + fraction.padEnd(decimals, '0'))
  if (!Number.isSafeInteger(scaled)) throw new MoneyError('OUT_OF_RANGE', `${value} is too large`)
  return scaled
}

/** "333.34" or 333.34 → 33334. Rejects more than 2 decimals instead of rounding. */
export const toPaise = (value) => toScaledInt(value, 2)

/** Like toPaise, but allows a leading minus: balances from the database, "-1000.00" → -100000. */
export function toSignedPaise(value) {
  const text = String(value).trim()
  if (text.startsWith('-')) return -toPaise(text.slice(1)) || 0
  return toPaise(text)
}

/** Exact integer → decimal string, e.g. (33334, 2) → "333.34". No float division. */
export function scaledToString(n, decimals) {
  assertInt(n, 'value')
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  const base = 10 ** decimals
  const whole = (abs - (abs % base)) / base
  if (decimals === 0) return `${sign}${whole}`
  return `${sign}${whole}.${String(abs % base).padStart(decimals, '0')}`
}

/** 33334 → "333.34". Use for numeric(14,2) columns and RPC arguments. */
export const paiseToDecimalString = (paise) => scaledToString(paise, 2)

/** Display only, e.g. 33334 → "₹333.34". */
export function formatMoney(paise, currency = 'INR', locale = 'en-IN') {
  assertInt(paise, 'amount')
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(paise / 100)
}

/**
 * "INR 1,234.50" with the currency code instead of the symbol: for PDF and
 * Excel exports, whose standard fonts have no ₹ glyph.
 */
export function formatMoneyCode(paise, currency = 'INR', locale = 'en-IN') {
  assertInt(paise, 'amount')
  return new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'code' })
    .format(paise / 100)
    .replaceAll('\u00a0', ' ')
}

/**
 * Formats a numeric value as returned by PostgREST (a JSON number or string),
 * e.g. 25000.5 → "₹25,000.50". Returns `fallback` for null.
 */
export function formatAmount(value, currency = 'INR', fallback = '—') {
  if (value === null || value === undefined || value === '') return fallback
  return formatMoney(toPaise(value), currency)
}

// ---------------------------------------------------------------------------
// Splitting (spec §7)
// ---------------------------------------------------------------------------

function assertUniqueMembers(rows) {
  const seen = new Set()
  for (const { memberId } of rows) {
    if (typeof memberId !== 'string' || memberId === '') {
      throw new MoneyError('INVALID_MEMBER', 'Every row needs a member')
    }
    if (seen.has(memberId)) throw new MoneyError('DUPLICATE_MEMBER', 'The same person is listed twice')
    seen.add(memberId)
  }
}

function assertPositiveTotal(totalPaise) {
  assertInt(totalPaise, 'Expense amount')
  if (totalPaise <= 0) throw new MoneyError('NON_POSITIVE_TOTAL', 'Enter an amount greater than zero')
}

/**
 * Split totalPaise in proportion to positive integer units (largest-remainder
 * method). Leftover paise go to the largest remainders; ties go to the smaller
 * memberId, so the result doesn't depend on input order. Always sums exactly
 * to totalPaise. Returns [{ memberId, sharePaise }] in input order.
 */
export function allocate(totalPaise, parts) {
  assertPositiveTotal(totalPaise)
  if (parts.length === 0) throw new MoneyError('NO_PARTICIPANTS', 'Select at least one participant')
  assertUniqueMembers(parts)

  const total = BigInt(totalPaise)
  let unitSum = 0n
  for (const part of parts) {
    if (!Number.isSafeInteger(part.units) || part.units <= 0) {
      throw new MoneyError('INVALID_UNITS', 'Every share must be greater than zero')
    }
    unitSum += BigInt(part.units)
  }

  const rows = parts.map((part) => {
    const product = total * BigInt(part.units)
    return { memberId: part.memberId, share: product / unitSum, remainder: product % unitSum }
  })

  let leftover = total - rows.reduce((sum, row) => sum + row.share, 0n)
  const order = [...rows].sort((a, b) =>
    a.remainder === b.remainder ? byId(a.memberId, b.memberId) : a.remainder > b.remainder ? -1 : 1,
  )
  for (const row of order) {
    if (leftover === 0n) break
    row.share += 1n
    leftover -= 1n
  }

  return rows.map((row) => ({ memberId: row.memberId, sharePaise: Number(row.share) }))
}

/** Equal split among the selected members. */
export function splitEqual(totalPaise, memberIds) {
  return allocate(
    totalPaise,
    memberIds.map((memberId) => ({ memberId, units: 1 })),
  )
}

/** Custom amounts: [{ memberId, amount }] in rupees (string or number). Must total exactly. */
export function splitCustom(totalPaise, shares) {
  assertPositiveTotal(totalPaise)
  if (shares.length === 0) throw new MoneyError('NO_PARTICIPANTS', 'Select at least one participant')
  assertUniqueMembers(shares)

  const rows = shares.map(({ memberId, amount }) => ({ memberId, sharePaise: toPaise(amount) }))
  const sum = rows.reduce((total, row) => total + row.sharePaise, 0)
  if (sum !== totalPaise) {
    throw new MoneyError(
      'SPLIT_TOTAL_MISMATCH',
      `Shares add up to ${paiseToDecimalString(sum)}, but the expense is ${paiseToDecimalString(totalPaise)}`,
    )
  }
  return rows
}

/** Percentages: [{ memberId, percent }] with up to 2 decimals. Must total exactly 100. */
export function splitPercentage(totalPaise, percentages) {
  const parts = percentages.map(({ memberId, percent }) => ({ memberId, units: toScaledInt(percent, 2) }))
  const basisPoints = parts.reduce((sum, part) => sum + part.units, 0)
  if (basisPoints !== 10000) {
    throw new MoneyError('PERCENT_TOTAL_MISMATCH', `Percentages add up to ${scaledToString(basisPoints, 2)}%, not 100%`)
  }
  return allocate(totalPaise, parts)
}

/** Weights: [{ memberId, weight }], e.g. adult 1, child 0.5 (up to 3 decimals, > 0). */
export function splitWeighted(totalPaise, weights) {
  return allocate(
    totalPaise,
    weights.map(({ memberId, weight }) => ({ memberId, units: toScaledInt(weight, 3) })),
  )
}

export const SPLIT_METHODS = ['equal', 'custom', 'percentage', 'weighted']

/**
 * One entry point for the four methods. rows: [{ memberId, amount?, percent?, weight? }].
 * Returns [{ memberId, sharePaise }].
 */
export function splitBy(method, totalPaise, rows) {
  switch (method) {
    case 'equal':
      return splitEqual(
        totalPaise,
        rows.map((row) => row.memberId),
      )
    case 'custom':
      return splitCustom(
        totalPaise,
        rows.map(({ memberId, amount }) => ({ memberId, amount })),
      )
    case 'percentage':
      return splitPercentage(
        totalPaise,
        rows.map(({ memberId, percent }) => ({ memberId, percent })),
      )
    case 'weighted':
      return splitWeighted(
        totalPaise,
        rows.map(({ memberId, weight }) => ({ memberId, weight })),
      )
    default:
      throw new MoneyError('INVALID_METHOD', `Unknown split method: ${method}`)
  }
}

function sumAmounts(values, label, { allowZero }) {
  let total = 0
  for (const value of values) {
    assertInt(value, label)
    if (value < 0 || (!allowZero && value === 0)) {
      throw new MoneyError(
        'INVALID_AMOUNT',
        `Each ${label} must be ${allowZero ? 'zero or more' : 'greater than zero'}`,
      )
    }
    total += value
  }
  if (!Number.isSafeInteger(total)) throw new MoneyError('OUT_OF_RANGE', `The ${label} total is too large`)
  return total
}

/**
 * The final check before an expense is saved (the server checks again).
 * payments: [{ memberId, amountPaise }]  splits: [{ memberId, sharePaise }]
 * eventMemberIds: Set of the member ids allowed on this expense.
 */
export function validateExpense({ amountPaise, payments, splits, eventMemberIds }) {
  assertPositiveTotal(amountPaise)
  if (payments.length === 0) throw new MoneyError('NO_PAYERS', 'Add at least one payer')
  if (splits.length === 0) throw new MoneyError('NO_PARTICIPANTS', 'Select at least one participant')
  assertUniqueMembers(payments)
  assertUniqueMembers(splits)

  for (const row of [...payments, ...splits]) {
    if (!eventMemberIds.has(row.memberId)) {
      throw new MoneyError('NOT_EVENT_MEMBER', 'Everyone on the expense must be part of this event')
    }
  }

  const paid = sumAmounts(
    payments.map((p) => p.amountPaise),
    'payment',
    { allowZero: false },
  )
  const shared = sumAmounts(
    splits.map((s) => s.sharePaise),
    'share',
    { allowZero: true },
  )

  if (paid !== amountPaise) {
    throw new MoneyError(
      'PAYMENT_TOTAL_MISMATCH',
      `Payers cover ${paiseToDecimalString(paid)}, but the expense is ${paiseToDecimalString(amountPaise)}`,
    )
  }
  if (shared !== amountPaise) {
    throw new MoneyError(
      'SPLIT_TOTAL_MISMATCH',
      `Shares add up to ${paiseToDecimalString(shared)}, but the expense is ${paiseToDecimalString(amountPaise)}`,
    )
  }
}

// ---------------------------------------------------------------------------
// Balances and settlements
// ---------------------------------------------------------------------------

/**
 * net = paid − share + settlements sent − settlements received.
 * Positive: should receive. Negative: needs to pay. Zero: settled.
 * memberIds: every member with financial history, including members who left.
 * expenses: [{ status, payments, splits }]; only 'approved' rows count.
 * settlements: [{ status, fromMemberId, toMemberId, amountPaise }]; only 'confirmed' rows count.
 */
export function computeBalances(memberIds, expenses, settlements) {
  const rows = new Map(
    memberIds.map((memberId) => [
      memberId,
      { memberId, paidPaise: 0, sharePaise: 0, sentPaise: 0, receivedPaise: 0, netPaise: 0 },
    ]),
  )
  const rowFor = (memberId) => {
    const row = rows.get(memberId)
    if (!row) throw new MoneyError('UNKNOWN_MEMBER', `${memberId} is not in this event`)
    return row
  }

  for (const expense of expenses) {
    if (expense.status !== 'approved') continue
    for (const payment of expense.payments) rowFor(payment.memberId).paidPaise += payment.amountPaise
    for (const split of expense.splits) rowFor(split.memberId).sharePaise += split.sharePaise
  }
  for (const settlement of settlements) {
    if (settlement.status !== 'confirmed') continue
    rowFor(settlement.fromMemberId).sentPaise += settlement.amountPaise
    rowFor(settlement.toMemberId).receivedPaise += settlement.amountPaise
  }

  let check = 0
  for (const row of rows.values()) {
    row.netPaise = row.paidPaise - row.sharePaise + row.sentPaise - row.receivedPaise
    check += row.netPaise
  }
  if (check !== 0) {
    throw new MoneyError('UNBALANCED', `Balances sum to ${check} paise instead of 0; the data is inconsistent`)
  }
  return [...rows.values()].sort((a, b) => byId(a.memberId, b.memberId))
}

/**
 * Greedy debtor–creditor matching: repeatedly settle the largest debt against
 * the largest credit. Gives at most (members − 1) transfers. Ties go to the
 * smaller memberId, so the output is deterministic.
 * balances: [{ memberId, netPaise }]
 */
export function suggestSettlements(balances) {
  const creditors = balances.filter((b) => b.netPaise > 0).map((b) => ({ memberId: b.memberId, left: b.netPaise }))
  const debtors = balances.filter((b) => b.netPaise < 0).map((b) => ({ memberId: b.memberId, left: -b.netPaise }))

  const owed = creditors.reduce((sum, c) => sum + c.left, 0)
  const owing = debtors.reduce((sum, d) => sum + d.left, 0)
  if (owed !== owing) {
    throw new MoneyError('UNBALANCED', `Credits (${owed}) and debts (${owing}) differ; the balances are inconsistent`)
  }

  const largestFirst = (a, b) => b.left - a.left || byId(a.memberId, b.memberId)
  const transfers = []
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(largestFirst)
    debtors.sort(largestFirst)
    const creditor = creditors[0]
    const debtor = debtors[0]
    const amountPaise = Math.min(creditor.left, debtor.left)
    transfers.push({ fromMemberId: debtor.memberId, toMemberId: creditor.memberId, amountPaise })
    creditor.left -= amountPaise
    debtor.left -= amountPaise
    if (creditor.left === 0) creditors.shift()
    if (debtor.left === 0) debtors.shift()
  }
  return transfers
}

/**
 * Guard for recording or confirming a payment against current balances
 * (approved expenses + confirmed settlements). Blocks paying yourself and
 * paying more than the payer owes or the receiver is owed. Partial payments pass.
 */
export function checkSettlement(balances, { fromMemberId, toMemberId, amountPaise }) {
  assertInt(amountPaise, 'Payment amount')
  if (amountPaise <= 0) throw new MoneyError('INVALID_AMOUNT', 'Payment amount must be greater than zero')
  if (fromMemberId === toMemberId) throw new MoneyError('SAME_MEMBER', 'A member cannot pay themselves')

  const from = balances.find((b) => b.memberId === fromMemberId)
  const to = balances.find((b) => b.memberId === toMemberId)
  if (!from || !to) throw new MoneyError('UNKNOWN_MEMBER', 'Both members must belong to this event')

  const owes = Math.max(0, -from.netPaise)
  const owed = Math.max(0, to.netPaise)
  if (amountPaise > owes) {
    throw new MoneyError('OVERPAYMENT', `They owe only ${paiseToDecimalString(owes)}`)
  }
  if (amountPaise > owed) {
    throw new MoneyError('OVERPAYMENT', `They are owed only ${paiseToDecimalString(owed)}`)
  }
}
