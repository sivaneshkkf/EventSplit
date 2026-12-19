import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import headers from '../../deploy/headers.json' with { type: 'json' }

const root = join(import.meta.dirname, '../..')
const read = (file) => readFileSync(join(root, file), 'utf8')

describe('deployment config (spec §25)', () => {
  it('Netlify sends exactly the headers in deploy/headers.json', () => {
    const toml = read('netlify.toml')
    for (const [name, value] of Object.entries(headers.security)) {
      expect(toml).toContain(`${name} = "${value}"`)
    }
    for (const path of headers.noCache)
      expect(toml).toMatch(new RegExp(`for = "${path}"\\s+\\[headers.values\\]\\s+Cache-Control = "no-cache"`))
    expect(toml).toContain('to = "/index.html"')
  })

  it('Vercel sends the same headers and serves index.html for app routes only', () => {
    const vercel = JSON.parse(read('vercel.json'))
    const all = vercel.headers.find((h) => h.source === '/(.*)').headers
    expect(Object.fromEntries(all.map((h) => [h.key, h.value]))).toEqual(headers.security)
    const rewrite = new RegExp('^' + vercel.rewrites[0].source + '$')
    expect(rewrite.test('/events/abc/expenses')).toBe(true)
    expect(rewrite.test('/sw.js')).toBe(false)
    expect(rewrite.test('/assets/index-abc.js')).toBe(false)
    for (const path of headers.noCache) {
      expect(vercel.headers.find((h) => h.source === path)?.headers[0].value).toBe('no-cache')
    }
  })

  it('the policy allows only this app, Supabase and Google Fonts to run or connect', () => {
    const csp = headers.security['Content-Security-Policy']
    expect(csp).toContain("script-src 'self';")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toMatch(/connect-src 'self' https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co/)
    expect(csp).not.toContain('unsafe-eval')
  })
})

describe('build check (no secrets in the bundle)', () => {
  const run = (files, env = {}) => {
    const dir = mkdtempSync(join(tmpdir(), 'dist-'))
    mkdirSync(join(dir, 'assets'))
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
    try {
      return {
        ok: true,
        out: execFileSync(process.execPath, [join(root, 'scripts/check-build.mjs'), dir], {
          env: { PATH: process.env.PATH, ...env },
          encoding: 'utf8',
          stdio: 'pipe',
        }),
      }
    } catch (error) {
      return { ok: false, out: `${error.stdout}${error.stderr}` }
    }
  }
  const jwt = (payload) =>
    `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.c2lnbmF0dXJlLXZhbHVl`
  const url = 'https://abcdefghijklmnopqrst.supabase.co'

  it('passes a build with the anon key', () => {
    const result = run({ 'assets/app.js': `const u="${url}",k="${jwt({ role: 'anon', iss: 'supabase' })}"` })
    expect(result).toMatchObject({ ok: true })
    expect(result.out).toContain('Supabase configured')
  })

  it('fails a build that contains the service-role key or a secret key', () => {
    expect(run({ 'assets/app.js': `const k="${jwt({ role: 'service_role', iss: 'supabase' })}"` }).out).toContain(
      'contains a service_role key',
    )
    expect(run({ 'assets/app.js': 'const k="sb_secret_abcdefghijklmnop"' }).ok).toBe(false)
  })

  it('fails a deploy build with no Supabase URL, and only warns locally', () => {
    expect(run({ 'index.html': '<html></html>' }, { NETLIFY: 'true' }).ok).toBe(false)
    expect(run({ 'index.html': '<html></html>' }).ok).toBe(true)
  })
})
