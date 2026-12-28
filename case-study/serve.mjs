// Local preview of the case-study page, applying the same _headers file the host will.
// Usage: node serve.mjs [port]
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const port = Number(process.argv[2] || 4380)
const headers = fs.readFileSync(path.join(dir, '_headers'), 'utf8').split('\n')
  .filter((line) => /^\s+\S/.test(line))
  .map((line) => [line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()])
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' }

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost').pathname
  const file = path.join(dir, url === '/' ? 'index.html' : url)
  for (const [name, value] of headers) res.setHeader(name, value)
  if (!file.startsWith(dir + path.sep) || !types[path.extname(file)] || !fs.existsSync(file)) {
    res.statusCode = 404
    return res.end('Not found')
  }
  res.setHeader('Content-Type', types[path.extname(file)])
  res.end(fs.readFileSync(file))
}).listen(port, '127.0.0.1', () => console.log(`Case study on http://localhost:${port}`))
