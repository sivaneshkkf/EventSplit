import { toPaise, toSignedPaise } from '@/utils/money'
import { requireSupabase } from './supabase'

/**
 * Dashboard statistics (spec §5.2) across the caller's events, from
 * get_my_dashboard (migration 20261217170000). Every amount keeps its
 * currency; nothing is added up across currencies. Event reports (spec §10)
 * are built in the browser from the expense, balance and settlement services.
 */
export async function getMyDashboard() {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_my_dashboard')
  if (error) throw error
  const d = data ?? {}
  const paise = (value) => toPaise(value ?? 0)
  return {
    totals: (d.totals ?? []).map((t) => ({
      currency: t.currency,
      totalSpentPaise: paise(t.total_spent),
      mySharePaise: paise(t.my_share),
      toPayPaise: paise(t.to_pay),
      toReceivePaise: paise(t.to_receive),
    })),
    categories: (d.categories ?? []).map((c) => ({
      currency: c.currency,
      categoryId: c.category_id,
      name: c.name,
      icon: c.icon,
      amountPaise: paise(c.amount),
    })),
    monthly: (d.monthly ?? []).map((m) => ({ currency: m.currency, month: m.month, amountPaise: paise(m.amount) })),
    recentExpenses: (d.recent_expenses ?? []).map((e) => ({
      ...e,
      amountPaise: paise(e.amount),
      mySharePaise: e.my_share === null || e.my_share === undefined ? null : paise(e.my_share),
    })),
    pendingSettlements: (d.pending_settlements ?? []).map((s) => ({ ...s, amountPaise: paise(s.amount) })),
    recentActivity: d.recent_activity ?? [],
  }
}

/**
 * Per-event totals for the landing page and event cards (get_my_event_stats,
 * migration 20261219100000): members, collection received and pending,
 * approved expenses (personal and fund parts), and the fund balance. One row
 * per event in its own currency; `fundBalancePaise` is null without a fund.
 */
export async function getMyEventStats() {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_my_event_stats')
  if (error) throw error
  const paise = (value) => toPaise(value ?? 0)
  return {
    uniquePeople: data?.unique_people ?? 0,
    events: (data?.events ?? []).map((e) => ({
      eventId: e.event_id,
      currency: e.currency,
      memberCount: e.member_count ?? 0,
      collectionEnabled: Boolean(e.collection_enabled),
      collectedPaise: paise(e.collected),
      pendingCollectionPaise: paise(e.pending_collection),
      expenseTotalPaise: paise(e.expense_total),
      expenseCount: e.expense_count ?? 0,
      personalPaidPaise: paise(e.personal_paid),
      fundPaidPaise: paise(e.fund_paid),
      fundBalancePaise: e.fund_balance === null || e.fund_balance === undefined ? null : toSignedPaise(e.fund_balance),
    })),
  }
}
