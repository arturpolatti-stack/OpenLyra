// Starts the built MCP server the way a client would and asks it three things over stdio.
import { spawn } from 'node:child_process'
import { clearTimeout, setTimeout } from 'node:timers'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'lyra-mcp-'))
const week = join(dir, 'week.json')
writeFileSync(
  week,
  JSON.stringify([
    {
      id: 'x1',
      title: 'PRIVATE-TITLE',
      date: '2026-06-04',
      startTime: '09:00',
      endTime: '12:00',
      location: null,
      attendees: ['private@example.com', 'b@example.com'],
    },
  ]),
)

const child = spawn(process.execPath, ['scripts/lyra-mcp.mjs'], {
  env: { ...process.env, LYRA_WEEK_FILE: week },
  stdio: ['pipe', 'pipe', 'inherit'],
})
const send = (id, method, params) =>
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
send(1, 'initialize', {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: { name: 'smoke', version: '0' },
})
send(2, 'tools/list')
send(3, 'tools/call', {
  name: 'check_slots',
  arguments: { slots: [{ date: '2026-06-04', startTime: '10:00', endTime: '11:00' }] },
})

let out = ''
const timer = setTimeout(() => fail('timed out'), 10000)
const fail = why => {
  console.error('smoke-mcp: ' + why)
  child.kill()
  process.exit(1)
}
child.stdout.on('data', d => {
  out += d
  if (out.trim().split('\n').length < 3) return
  clearTimeout(timer)
  child.kill()
  const [init, list, call] = out
    .trim()
    .split('\n')
    .map(l => JSON.parse(l))
  if (init.result.serverInfo.name !== 'lyra') fail('bad initialize')
  if (list.result.tools.length !== 3) fail('expected three tools')
  const slot = call.result.structuredContent.slots[0]
  if (slot.status !== 'blocked' && slot.status !== 'costs')
    fail('a slot inside a three-hour meeting should not be free')
  if (out.includes('PRIVATE') || out.includes('private@')) fail('calendar text leaked')
  console.log('smoke-mcp ok:', slot.status)
  process.exit(0)
})
