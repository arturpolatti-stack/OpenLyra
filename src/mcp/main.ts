/**
 * Runs the Lyra MCP server over stdio: `node dist/mcp.js`.
 *
 *   LYRA_WEEK_FILE   path to a JSON file with the week: an array of calendar events (required)
 *   LYRA_RULES_FILE  path to a rules file, as `exportRulesFile()` writes it (optional)
 *
 * Both files are read again on every call. Nothing is written, nothing leaves the machine: the only
 * output is the answers on stdout; diagnostics go to stderr and never include event text.
 */

import { handleLine, type ServerContext } from './server'

declare const process: {
  env: Record<string, string | undefined>
  stdin: { setEncoding(e: string): void; on(ev: string, cb: (chunk: string) => void): void }
  stdout: { write(s: string): void }
  stderr: { write(s: string): void }
  exit(code: number): never
}
interface Fs {
  readFileSync(path: string, enc: 'utf8'): string
}

async function main(): Promise<void> {
  const fs = (await import('node:fs' as string)) as Fs
  const weekFile = process.env.LYRA_WEEK_FILE
  const rulesFile = process.env.LYRA_RULES_FILE
  if (!weekFile) {
    process.stderr.write('lyra-mcp: set LYRA_WEEK_FILE to a JSON file with the week (an array of events).\n')
    process.exit(2)
  }

  const read = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'))
  const ctx: ServerContext = {
    loadWeek: () => {
      try {
        const data = read(weekFile)
        if (!Array.isArray(data)) throw new Error('not a list')
        return data
      } catch {
        process.stderr.write('lyra-mcp: could not read the week file as a JSON list of events.\n')
        throw new Error('week unavailable')
      }
    },
    loadRules: rulesFile
      ? () => {
          try {
            return fs.readFileSync(rulesFile, 'utf8')
          } catch {
            process.stderr.write('lyra-mcp: could not open the rules file.\n')
            return null // refused by the server, never replaced by the defaults
          }
        }
      : undefined,
  }

  let pending = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', chunk => {
    pending += chunk
    let at: number
    while ((at = pending.indexOf('\n')) >= 0) {
      const line = pending.slice(0, at).trim()
      pending = pending.slice(at + 1)
      if (!line) continue
      const out = handleLine(line, ctx)
      if (out !== null) process.stdout.write(out + '\n')
    }
  })
}

void main()
