import { describe, expect, it } from 'vitest'
import { averagePaise, outstandingPaise } from '@/features/landing/overview'

describe('event dashboard figures', () => {
  it('works out outstanding settlement and averages', () => {
    expect(outstandingPaise([{ netPaise: 500 }, { netPaise: -300 }, { netPaise: -200 }])).toBe(500)
    expect(outstandingPaise(undefined)).toBe(0)
    expect(averagePaise(100050, 3)).toBe(33350)
    expect(averagePaise(100, 0)).toBe(0)
  })
})
