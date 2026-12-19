// Runs after every `npm run build` (postbuild). Fails the build when:
//  - a Supabase secret (service-role JWT or sb_secret_ key) ended up in dist/, or
//  - a deploy build (CI, Netlify, Vercel) has no Supabase URL baked in.
// Usage: node scripts/check-build.mjs [distDir]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const dist = process.argv[2] ?? 'dist'
const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else if (/\.(js|html|json|webmanifest|css|map)$/.test(name)) files.push(path)
  }
}
walk(dist)

const problems = []
let configured = false
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  if (/sb_secret_[A-Za-z0-9_-]{10,}/.test(text)) problems.push(`${file}: contains an sb_secret_ key`)
  for (const [jwt] of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g)) {
    try {
      const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'))
      if (payload.role === 'service_role') problems.push(`${file}: contains a service_role key`)
    } catch {
      // not a JWT after all
    }
  }
  if (/https:\/\/[a-z0-9]{20}\.supabase\.co/.test(text)) configured = true
}

const deploying = Boolean(process.env.CI || process.env.NETLIFY || process.env.VERCEL)
if (!configured) {
  const message = 'No Supabase project URL in the build: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  if (deploying) problems.push(message)
  else console.warn(`check-build: warning: ${message} (the app will show its setup notice)`)
}

if (problems.length) {
  console.error(`check-build: FAILED\n  ${problems.join('\n  ')}`)
  process.exit(1)
}
console.log(`check-build: ${files.length} files checked, no secrets${configured ? ', Supabase configured' : ''}.`)
