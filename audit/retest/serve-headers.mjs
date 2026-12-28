// Static server that applies a Cloudflare-style _headers file, to try the security headers locally.
// Usage: node serve-headers.mjs <distDir> <port> [extra connect-src for the local API]
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const [dir, port, extraConnect] = process.argv.slice(2)
const rules = []; let cur = null
for (const line of fs.readFileSync(path.join(dir, '_headers'), 'utf8').split('\n')) {
  if (!line.trim() || line.trim().startsWith('#')) continue
  if (!/^\s/.test(line)) { cur = { pattern: line.trim(), headers: [] }; rules.push(cur) } else { const i = line.indexOf(':'); cur.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]) }
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.txt': 'text/plain' }
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x').pathname
  let file = path.join(dir, url)
  if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dir, 'index.html')
  for (const r of rules) if (r.pattern.endsWith('*') ? url.startsWith(r.pattern.slice(0, -1)) : url === r.pattern) for (let [k, v] of r.headers) { if (extraConnect && k.toLowerCase() === 'content-security-policy') v = v.replace("connect-src 'self'", `connect-src 'self' ${extraConnect}`); res.setHeader(k, v) }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file))
}).listen(Number(port))
