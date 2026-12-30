// End-to-end replay of the mod's hooks against a simulated engine: no network, no paid pings.
// Each case drives the real hooks/register.tsx through a situation that once went wrong.
//   bun scripts/replay.ts            every case, exit 1 if any fails
//   bun scripts/replay.ts <register> the same against another checkout's hooks/register.tsx
import { resolve } from 'node:path'

Bun.plugin({
  name: 'simulated-engine',
  setup(b) {
    b.module('claude-code', () => ({
      loader: 'object',
      exports: {
        atom: (k: { key: string }, init: unknown) => ({ key: k.key, init }),
        read: async ($: any, a: any) => ($.state.has(a.key) ? $.state.get(a.key) : a.init),
        update: async ($: any, a: any, f: (v: any) => unknown) =>
          void $.state.set(a.key, f($.state.has(a.key) ? $.state.get(a.key) : a.init)),
      },
    }))
    const jsx = () => null
    for (const m of ['react/jsx-runtime', 'react/jsx-dev-runtime'])
      b.module(m, () => ({ loader: 'object', exports: { jsx, jsxs: jsx, jsxDEV: jsx, Fragment: null } }))
  },
})

const TARGET = resolve(process.argv[2] ?? `${import.meta.dir}/../hooks/register.tsx`)
const MIN = 60_000
const T0 = Date.parse('2026-12-30T12:00:00Z')
let clock = T0
let boots = 0
const settle = () => new Promise(r => setTimeout(r, 5))
const usage = (read: number, write: number, input = 3, more = {}) => ({
  cache_read_input_tokens: read, cache_creation_input_tokens: write, input_tokens: input, output_tokens: 5, ...more,
})

async function boot(o: any = {}) {
  clock = T0
  const { register } = await import(`${TARGET}?${boots++}`) // fresh module state
  const hooks: Record<string, any[]> = {}
  const timers: { ms: number; fn: () => void }[] = []
  const log = { toasts: [] as string[], forks: 0, http: 0 }
  register((ev: string, m: any, f?: any) => {
    ;(hooks[f && m.command ? `${ev}:${m.command}` : ev] ??= []).push(f ?? m)
    return { catch() {} }
  })
  const store = new Map<string, any>(Object.entries(o.store ?? {}))
  const $: any = {
    state: new Map(),
    store: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => void store.set(k, v) },
    clock: { now: async () => clock, every: (ms: number, fn: () => void) => timers.push({ ms, fn }) },
    ui: {
      toast: (t: string) => log.toasts.push(t),
      notify: async (t: string) => (log.toasts.push(t), { isSent: true }),
      open: async () => ({}), close: async () => ({}),
    },
    command: { register: async () => {}, run: async () => {} },
    session: {
      surfaces: async () => ['terminal'],
      model: async () => o.model ?? 'claude-opus-5-5',
      messages: async () => o.messages ?? [],
      usage: async () => {
        const tokens = o.tokens ?? 452_000
        await o.usageGate
        return {
          context: { tokens, window: 1e6, breakdown: { categories: [{ name: 'Messages', kind: 'used', tokens }], totalTokens: tokens } },
          rateLimits: o.rate ?? [],
        }
      },
      authorize: async () => o.auth ?? { kind: 'bearer', handle: 'h' },
    },
    http: { fetch: async () => (log.http++, o.http ? o.http() : { status: 200, ok: true, headers: {}, text: JSON.stringify(o.account ?? {}) }) },
    fs: { stat: async () => ({ size: o.size ?? 1000 }), read: async () => '', write: async () => {} },
    model: { fork: async () => (log.forks++, o.fork()) },
  }
  const fire = async (ev: string, e: any = {}, res: any = {}) => {
    let r = res
    for (const h of hooks[ev] ?? []) r = await h($, e, async () => res)
    await settle()
    return r
  }
  await fire('session.start', { cwd: '/x' })
  return {
    o, log, store, fire,
    reply: async (u: any) => {
      const g = hooks['turn.step']![0]($, {}, async function* () { return { usage: u } })
      while (!(await g.next()).done);
      await settle()
    },
    /** Time passes with the 15s Warm check running. */
    pass: async (ms: number) => {
      for (const end = clock + ms; clock < end; ) {
        clock += 15_000
        for (const t of timers) if (t.ms === 15_000) t.fn()
        await new Promise(r => setImmediate(r))
      }
      await settle()
    },
    warmOn: () => $.state.set('warmUntil', clock + 8 * 60 * MIN),
    isWarm: () => ($.state.get('warmUntil') ?? null) !== null,
    snap: () => $.state.get('snapshot'),
  }
}
type Sim = Awaited<ReturnType<typeof boot>>
/** A session with a warm 452k cache and Warm on. */
async function warmed(o: any = {}): Promise<Sim> {
  const s = await boot({ fork: () => ({ isAnswered: true, usage: usage(452_000, 0) }), ...o })
  await s.reply(usage(450_000, 2000))
  s.warmOn()
  return s
}
const held = () => {
  let release!: (v?: unknown) => void
  const wait = new Promise<any>(r => (release = r))
  return { wait, release }
}
const FAILED = { status: 500, ok: false, headers: {}, text: '' }
const today = (s: Sim) => Object.values<any>(s.store.get('tallyDays') ?? {}).reduce((n, d) => n + d.pingUsd, 0)

let failed = 0
function check(what: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)}${ok ? '' : `, want ${JSON.stringify(want)}`}`)
}

console.log('1. Prices: what a cold 452k cache is said to cost to rebuild')
for (const [model, want] of [
  ['claude-opus-5-6', '3.62'], ['claude-opus-5-5[1m]', '3.62'], ['claude-opus-5', '4.52'],
  ['claude-fable-5-2', '7.23'], ['claude-fable-5-1', '9.04'], ['claude-sonnet-5-6', '1.81'], ['claude-haiku-5-5', '0.45'],
]) {
  const s = await boot({ model })
  await s.reply(usage(450_000, 2000))
  await s.pass(56 * MIN)
  check(model!, s.log.toasts.at(-1)?.match(/\$([\d.]+)/)?.[1], want)
}
for (const [model, want] of [['claude-opus-5-6', '$0.2 '], ['claude-sonnet-5-5', '$0.1 '], ['claude-haiku-5-5', '$0.05 ']]) {
  const s = await boot({ model })
  check(`${model} read price`, (await s.fire('command.run:cache-status')).text.match(/input, (\$[\d.]+ )cache read/)?.[1], want)
}

console.log('2. Subagents leave Warm and the main cache alone')
{
  const s = await warmed()
  await s.fire('turn.start', { agentId: 'a' })
  check('warm after a subagent starts', s.isWarm(), true)
  await s.fire('session.compact', { trigger: 'auto', agentId: 'a' }, { messages: [] })
  check('cache still held after a subagent compacts', s.snap().cache.lastAt !== null, true)
  await s.fire('turn.start', {})
  check('warm after your own message', s.isWarm(), false)
}

console.log('3. A ping that misses stops Warm, once')
for (const [what, u] of [['mostly missed', usage(20_000, 432_000)], ['caching off', usage(0, 0, 452_000)]] as const) {
  const s = await warmed({ fork: () => ({ isAnswered: true, usage: u }) })
  await s.pass(59 * MIN)
  check(what, [s.log.forks, s.isWarm(), today(s)], [1, false, 0])
}
{
  const s = await warmed({ fork: () => ({ isAnswered: false, reason: 'api-error', usage: usage(0, 0, 0) }) })
  await s.pass(55 * MIN)
  check('an API error keeps Warm on to retry', s.isWarm(), true)
  const t = await boot()
  await t.reply(usage(0, 0, 452_000))
  check('a reply that cached nothing is not called warm', t.snap().cache.lastAt, null)
}

console.log('4. A slow account request holds nothing up')
{
  const h = held()
  const s = await boot()
  clock += 6 * MIN
  s.o.http = () => h.wait
  s.o.tokens = 500_000
  await s.fire('session.measure')
  check('context during the request', s.snap().context.used, 500_000)
  s.o.tokens = 600_000
  await s.fire('turn.complete', { usage: usage(599_000, 1000) })
  check('context after a turn ends meanwhile', s.snap().context.used, 600_000)
  s.o.tokens = 30_000
  let isDone = false
  void s.fire('session.compact', { trigger: 'auto' }, { messages: [] }).then(() => (isDone = true))
  await settle()
  await settle()
  check('compaction finished during the request', isDone, true)
  h.release({ status: 200, ok: true, headers: {}, text: JSON.stringify({ five_hour: { utilization: 42, resets_at: new Date(clock + 60 * MIN).toISOString() } }) })
  await settle()
  await settle()
  check('limits drawn once it answers', s.snap().limits.map((l: any) => l.usage), [42])
  check('and it was asked once', s.log.http, 2)
}
{
  const h = held()
  const s = await boot()
  s.o.usageGate = h.wait
  await s.fire('session.measure')
  const before = s.log.http
  const p = s.fire('command.run:cache-refresh')
  await settle()
  h.release()
  await p
  check('/cache-refresh during a refresh asks the account', s.log.http - before, 1)
}

console.log('5. The cache lifetime comes with each reply, however long the transcript')
{
  const s = await boot({ size: 5e6 })
  await s.reply(usage(450_000, 2000, 3, { ephemeral_5m_input_tokens: 2000, ephemeral_1h_input_tokens: 0 }))
  check('minutes', [s.snap().cache.ttlMs / MIN, s.store.get('ttlMs') / MIN], [5, 5])
}

console.log('6. A window that has reset is dropped')
{
  const s = await boot({
    rate: [{ kind: 'five_hour', percentUsed: 95, resetsAt: new Date(T0 - 120 * MIN).toISOString() }],
    account: { five_hour: { utilization: 0, resets_at: null } },
  })
  await settle()
  check('session limit', s.snap().limits.map((l: any) => l.usage), [0])
}

console.log('7. /resume shows the resumed conversation')
{
  const s = await boot()
  await s.reply(usage(450_000, 2000))
  s.o.tokens = 30_000
  await s.fire('classic.SessionStart', { source: 'resume', seconds_since_last_response: 60, transcript_path: '' })
  check('context, hit rate', [s.snap().context.used, s.snap().cache.hitRate], [30_000, null])
  await s.fire('classic.PostModelSwitch', { source: 'resume', cache_ttl: '1h' })
  check('cache still held after the resumed model is restored', s.snap().cache.lastAt !== null, true)
  await s.fire('classic.PostModelSwitch', { source: 'command', cache_ttl: '1h' })
  check('and gone after a switch you make', s.snap().cache.lastAt, null)
}

console.log('8. Files is counted again after a compaction')
{
  const s = await boot({ messages: [{ role: 'assistant', text: 'x'.repeat(200), toolUses: [{ tool: 'Read', input: {}, text: 'z'.repeat(800) }] }] })
  check('before', s.snap().context.parts.files > 0, true)
  s.o.messages = [{ role: 'user', text: 'summary', toolUses: [] }]
  s.o.tokens = 30_000
  await s.fire('session.compact', { trigger: 'manual' }, { messages: [] })
  check('after', s.snap().context.parts.files, 0)
}

console.log('9. A message or /clear while a ping is in flight')
for (const what of ['message', 'clear']) {
  const h = held()
  const s = await warmed({ fork: () => h.wait })
  await s.pass(55 * MIN)
  if (what === 'message') await s.fire('turn.start')
  else await s.fire('session.end', { reason: 'clear' })
  h.release({ isAnswered: true, usage: usage(452_000, 0) })
  await settle()
  if (what === 'message') check('message: warm', s.isWarm(), false)
  else {
    check('clear: the new conversation is not called cached', s.snap().cache.lastAt, null)
    await s.pass(MIN)
    check('clear: warm', s.isWarm(), false)
  }
}

console.log('10. An API-key session leaves the shared request to the others')
{
  const s = await boot({ auth: { kind: 'api-key', handle: 'h' } })
  check('claimed', s.store.has('accountAskedAt'), false)
}

console.log('11. The cold warning says 5m')
{
  const s = await boot()
  await s.reply(usage(450_000, 2000))
  clock += 5000
  await s.pass(56 * MIN)
  check('notice', s.log.toasts.at(-1)?.match(/in (\w+)/)?.[1], '5m')
}

console.log("12. Warm's savings: one re-write a run, less every ping")
{
  const s = await boot({ store: { autoWarmAt: 300_000 }, fork: () => ({ isAnswered: true, usage: usage(452_000, 0) }) })
  await s.reply(usage(450_000, 2000))
  await s.pass(8 * 60 * MIN)
  check('pings, saved $', [s.log.forks, today(s).toFixed(2)], [8, '2.89'])
  const run = (await s.fire('command.run:cache-status')).text.match(/This run: ≈\$([\d.]+)/)?.[1]
  check('and /cache-status agrees', run, '2.89')
}

console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
