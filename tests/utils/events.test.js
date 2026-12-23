import { describe, expect, it } from 'vitest'
import { DEFAULT_FILTERS, filterEvents, matchesDate } from '@/features/event-management/eventFilters'
import { formatDate, formatDateRange, formatDateRangeShort, isISODate, statusForDates, todayISO } from '@/utils/dates'
import { formatAmount, MoneyError, paiseToDecimalString, toPaise } from '@/utils/money'
import { EVENT_FORM_DEFAULTS, eventSchema, eventToFormValues } from '@/validations/event.schemas'

const TODAY = '2027-03-15'

function ev(overrides) {
  return {
    id: overrides.id ?? overrides.name,
    name: 'Event',
    event_type: 'travel',
    status: 'upcoming',
    location: null,
    description: null,
    start_date: '2027-03-01',
    end_date: null,
    created_at: '2027-01-01T00:00:00Z',
    ...overrides,
  }
}

describe('money', () => {
  it('parses decimals to integer paise exactly', () => {
    expect(toPaise('25000.5')).toBe(2500050)
    expect(toPaise(0.1)).toBe(10)
    expect(toPaise('333.34')).toBe(33334)
    expect(paiseToDecimalString(2500050)).toBe('25000.50')
  })

  it('rejects more than 2 decimals and negatives instead of rounding', () => {
    expect(() => toPaise('1.005')).toThrow(MoneyError)
    expect(() => toPaise('-1')).toThrow(MoneyError)
    expect(() => toPaise('abc')).toThrow(MoneyError)
  })

  it('formats PostgREST numerics in the event currency', () => {
    expect(formatAmount(25000.5, 'INR')).toBe('₹25,000.50')
    expect(formatAmount('1000', 'USD')).toBe('$1,000.00')
    expect(formatAmount(null, 'INR')).toBe('—')
  })
})

describe('dates', () => {
  it('validates calendar dates', () => {
    expect(isISODate('2027-02-28')).toBe(true)
    expect(isISODate('2027-02-30')).toBe(false)
    expect(isISODate('27-02-28')).toBe(false)
    expect(isISODate('')).toBe(false)
  })

  it('formats dates without shifting the day', () => {
    expect(formatDate('2027-01-10')).toBe('10 Jan 2027')
    expect(formatDateRange('2027-01-10', '2027-01-14')).toBe('10 Jan 2027 – 14 Jan 2027')
    expect(formatDateRange('2027-01-10', '2027-01-10')).toBe('10 Jan 2027')
    expect(formatDateRange('2027-01-10', null)).toBe('10 Jan 2027')
  })

  it('shortens a range that shares its month or year', () => {
    expect(formatDateRangeShort('2027-01-10', '2027-01-14')).toBe('10 – 14 Jan 2027')
    expect(formatDateRangeShort('2027-01-28', '2027-02-02')).toBe('28 Jan – 2 Feb 2027')
    expect(formatDateRangeShort('2026-12-30', '2027-01-02')).toBe('30 Dec 2026 – 2 Jan 2027')
    expect(formatDateRangeShort('2027-01-10', '2027-01-10')).toBe('10 Jan 2027')
    expect(formatDateRangeShort('2027-01-10', null)).toBe('10 Jan 2027')
    expect(formatDateRangeShort(null, null)).toBe('')
  })

  it('gives today in local time', () => {
    expect(todayISO(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05')
  })

  it('suggests a status from the dates', () => {
    expect(statusForDates('2027-03-20', '2027-03-25', TODAY)).toBe('upcoming')
    expect(statusForDates('2027-03-10', '2027-03-20', TODAY)).toBe('active')
    expect(statusForDates('2027-03-15', '', TODAY)).toBe('active')
    expect(statusForDates('2027-03-01', '2027-03-14', TODAY)).toBe('completed')
    expect(statusForDates('2027-03-14', null, TODAY)).toBe('completed')
  })
})

describe('event list filters', () => {
  const events = [
    ev({
      name: 'Ooty Trip',
      location: 'Ooty',
      start_date: '2027-03-10',
      end_date: '2027-03-20',
      status: 'active',
      created_at: '2027-01-03T00:00:00Z',
    }),
    ev({
      name: 'goa wedding',
      event_type: 'wedding',
      start_date: '2027-04-01',
      status: 'upcoming',
      created_at: '2027-01-01T00:00:00Z',
    }),
    ev({
      name: 'Bike Ride',
      event_type: 'bike_trip',
      start_date: '2027-02-01',
      end_date: '2027-02-02',
      status: 'completed',
      created_at: '2027-01-02T00:00:00Z',
    }),
  ]
  const names = (list) => list.map((e) => e.name)

  it('searches name, location and type label, case-insensitively', () => {
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, q: 'ooty' }, TODAY))).toEqual(['Ooty Trip'])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, q: 'WEDDING' }, TODAY))).toEqual(['goa wedding'])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, q: 'bike trip' }, TODAY))).toEqual(['Bike Ride'])
  })

  it('filters by type, status and date', () => {
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, type: 'wedding' }, TODAY))).toEqual(['goa wedding'])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, status: 'completed' }, TODAY))).toEqual(['Bike Ride'])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, date: 'upcoming' }, TODAY))).toEqual(['goa wedding'])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, date: 'ongoing' }, TODAY))).toEqual(['Ooty Trip'])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, date: 'past' }, TODAY))).toEqual(['Bike Ride'])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, date: 'this_month' }, TODAY))).toEqual(['Ooty Trip'])
  })

  it('treats a one-day event as ongoing only on its day', () => {
    expect(matchesDate(ev({ start_date: TODAY }), 'ongoing', TODAY)).toBe(true)
    expect(matchesDate(ev({ start_date: '2027-03-14' }), 'ongoing', TODAY)).toBe(false)
  })

  it('sorts', () => {
    // Default: recently created first (the landing page's first sort option).
    expect(names(filterEvents(events, DEFAULT_FILTERS, TODAY))).toEqual(['Ooty Trip', 'Bike Ride', 'goa wedding'])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, sort: 'start_desc' }, TODAY))).toEqual([
      'goa wedding',
      'Ooty Trip',
      'Bike Ride',
    ])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, sort: 'start_asc' }, TODAY))).toEqual([
      'Bike Ride',
      'Ooty Trip',
      'goa wedding',
    ])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, sort: 'name' }, TODAY))).toEqual([
      'Bike Ride',
      'goa wedding',
      'Ooty Trip',
    ])
    expect(names(filterEvents(events, { ...DEFAULT_FILTERS, sort: 'created_desc' }, TODAY))).toEqual([
      'Ooty Trip',
      'Bike Ride',
      'goa wedding',
    ])
  })

  it('does not mutate its input and copes with no data', () => {
    const copy = [...events]
    filterEvents(events, { ...DEFAULT_FILTERS, sort: 'name' }, TODAY)
    expect(events).toEqual(copy)
    expect(filterEvents(undefined)).toEqual([])
  })
})

describe('event form schema', () => {
  const valid = {
    ...EVENT_FORM_DEFAULTS,
    name: '  Ooty Trip ',
    startDate: '2027-01-10',
    endDate: '2027-01-14',
    budget: '25000.50',
  }

  it('accepts a valid event and trims the name', () => {
    const result = eventSchema.safeParse(valid)
    expect(result.success).toBe(true)
    expect(result.data.name).toBe('Ooty Trip')
  })

  function errorsFor(values) {
    const result = eventSchema.safeParse(values)
    return Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]))
  }

  it('requires a name and a start date', () => {
    const errors = errorsFor({ ...valid, name: '   ', startDate: '' })
    expect(errors.name).toMatch(/enter a name/i)
    expect(errors.startDate).toMatch(/start date/i)
  })

  it('rejects an end date before the start date', () => {
    expect(errorsFor({ ...valid, endDate: '2027-01-09' }).endDate).toMatch(/can't be before/i)
  })

  it('rejects budgets with more than 2 decimals, signs or text', () => {
    for (const budget of ['10.555', '-5', '1e3', 'abc']) {
      expect(errorsFor({ ...valid, budget }).budget).toMatch(/at most 2 decimals/i)
    }
    expect(eventSchema.safeParse({ ...valid, budget: '' }).success).toBe(true)
  })

  it('rejects budgets too large for the database column', () => {
    expect(eventSchema.safeParse({ ...valid, budget: '999999999999.99' }).success).toBe(true)
    expect(errorsFor({ ...valid, budget: '1000000000000' }).budget).toMatch(/too large/i)
    expect(errorsFor({ ...valid, budget: '123456789012345678901234' }).budget).toMatch(/too large/i)
  })

  it('rejects unknown types and currencies', () => {
    const errors = errorsFor({ ...valid, eventType: 'spaceflight', currency: 'XYZ' })
    expect(errors.eventType).toBeTruthy()
    expect(errors.currency).toBeTruthy()
  })

  it('maps an event row to form values', () => {
    expect(
      eventToFormValues({
        name: 'Ooty',
        event_type: 'tour',
        description: null,
        location: 'Ooty',
        start_date: '2027-01-10',
        end_date: null,
        currency: 'INR',
        budget: 25000.5,
        require_expense_approval: false,
      }),
    ).toEqual({
      name: 'Ooty',
      eventType: 'tour',
      description: '',
      location: 'Ooty',
      startDate: '2027-01-10',
      endDate: '',
      currency: 'INR',
      budget: '25000.5',
      requireExpenseApproval: false,
    })
  })
})
