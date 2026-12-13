import type { On, SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const PANE = {
  plugin: 'pin',
  component: 'Pane',
  requestId: 'pins',
  props: {
    title: 'Pinned',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const RUN = {
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 160 },
} as const

test('/pin 2 pins the second newest reply and the pane shows it', async ($, on) => {
  let stored: unknown = undefined
  let version = 0
  on('session.messages', () => ({
    value: [
      { role: 'assistant', text: 'first reply about caching', toolUses: [], uuid: 'a' },
      { role: 'user', text: '1 について', toolUses: [], uuid: 'b' },
      { role: 'assistant', text: 'second reply', toolUses: [], uuid: 'c' },
      { role: 'assistant', text: 'third reply', toolUses: [], uuid: 'd' },
    ],
  }))
  on('state.get', () => ({
    value: { value: stored, version },
  }))
  on('state.set', (_, e) => {
    stored = e.value
    version += 1
    return { value: { isSet: true, version } }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))

  const ran = await $.command.run({ ...RUN, command: 'pin', args: '2' })
  expect(JSON.stringify(ran)).toContain('second reply')
  expect(JSON.stringify(stored)).toContain('second reply')

  const ran2 = await $.command.run({ ...RUN, command: 'pin', args: 'caching' })
  expect(JSON.stringify(ran2)).toContain('first reply')

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /📌 2/ })).toBeDefined()
  await ui.unmount()
})

test('unpinning the last pin closes the pane', async ($, on) => {
  let stored: unknown = [{ id: 'a', text: 'only pin', pinnedAt: 0 }]
  const closed: string[] = []
  on('session.messages', () => ({ value: [] }))
  on('state.get', () => ({ value: { value: stored, version: 1 } }))
  on('state.set', (_, e) => {
    stored = e.value
    return { value: { isSet: true, version: 2 } }
  })
  on('ui.close', (_, e) => {
    closed.push(e.id)
    return { value: undefined }
  })

  await $.command.run({ ...RUN, command: 'unpin', args: '' })
  expect(stored).toEqual([])
  expect(closed).toEqual(['pins'])
})

for (const { reason, expected } of [
  { reason: 'clear', expected: ['pins'] },
  { reason: 'other', expected: [] },
] as const) {
  test(`session.end (${reason}) closes ${expected.length} panes and keeps the stored pins`, async ($, on) => {
    const closed: string[] = []
    let writes = 0
    on('session.end', (_, e) => ({ sessionId: e.sessionId }))
    on('state.set', () => {
      writes += 1
      return { value: { isSet: true, version: 2 } }
    })
    on('ui.close', (_, e) => {
      closed.push(e.id)
      return { value: undefined }
    })

    await $.session.end({ reason, sessionId: 's1', resume: { id: 's1' } })
    expect(closed).toEqual([...expected])
    expect(writes).toBe(0)
  })
}

const replies: SessionMessage[] = [
  { role: 'user', text: 'Explain item 1', toolUses: [], uuid: 'u1' },
  { role: 'assistant', text: 'some reply', toolUses: [], uuid: 'a1' },
]

function seed(on: On, messages: SessionMessage[]) {
  let stored: unknown = []
  on('session.messages', () => ({ value: messages }))
  on('state.get', () => ({ value: { value: stored, version: 1 } }))
  on('state.set', (_, e) => {
    stored = e.value
    return { value: { isSet: true, version: 2 } }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
}

test('auto answers in English after an English prompt', async ($, on) => {
  seed(on, [...replies, { role: 'user', text: '/pin', toolUses: [], uuid: 'u2' }])
  const ran = await $.command.run({ ...RUN, command: 'pin', args: '1' })
  expect(JSON.stringify(ran)).toContain('Pinned: some reply')
})

test('auto answers in Japanese after a Japanese prompt', async ($, on) => {
  seed(on, [{ role: 'user', text: '1 について解説して', toolUses: [], uuid: 'u0' }, ...replies.slice(1)])
  const ran = await $.command.run({ ...RUN, command: 'pin', args: '1' })
  expect(JSON.stringify(ran)).toContain('ピン留めしました: some reply')
})

test('the language option overrides the prompts', { options: { language: 'ja' } }, async ($, on) => {
  seed(on, replies)
  const ran = await $.command.run({ ...RUN, command: 'pin', args: '1' })
  expect(JSON.stringify(ran)).toContain('ピン留めしました')
})

const PICKER = {
  ...PANE,
  requestId: 'pin-picker',
  props: { ...PANE.props, title: 'Pin which message?', isFocused: true },
} as const

const REPLY = {
  plugin: 'pin',
  component: 'AssistantMessage',
  surface: 'terminal',
  props: { text: 'a reply', isFirstOfReply: true },
} as const

const three: SessionMessage[] = [
  { role: 'assistant', text: 'oldest', toolUses: [], uuid: 'a1' },
  { role: 'assistant', text: 'middle', toolUses: [], uuid: 'a2' },
  { role: 'assistant', text: 'newest', toolUses: [], uuid: 'a3' },
]

function seedPicker(on: On, whilePicking: () => Promise<unknown>, isPlaced = true) {
  const state = new Map<string, unknown>()
  let version = 0
  on('session.messages', () => ({ value: three }))
  on('state.get', (_, e) => ({ value: { value: state.get(e.key), version } }))
  on('state.set', (_, e) => {
    state.set(e.key, e.value)
    version += 1
    return { value: { isSet: true, version } }
  })
  on('ui.focus', { plugin: '*' }, () => ({}))
  on('ui.open', async (_, e) =>
    e.id !== 'pin-picker'
      ? { value: { isPlaced: true } }
      : isPlaced
        ? { value: { isPlaced: true, origin: { kind: 'plugin' }, value: await whilePicking() } }
        : { value: { isPlaced: false, reason: 'no-surface' } },
  )
  return state
}

test('/pin highlights only the focused message, and clears it once picked', async ($, on) => {
  const isHighlighted = async (requestId: string) => {
    const ui = await $.ui.mount({ ...REPLY, requestId })
    const box = await ui.find({ type: 'Box' })
    await ui.unmount()
    return box?.props['backgroundColor'] === 'diffAdded'
  }
  const during: boolean[] = []
  const state = seedPicker(on, async () => {
    await $.ui.focus({
      component: 'Pane',
      requestId: 'pin-picker',
      plugin: 'pin',
      element: 'a2',
      origin: { kind: 'person' },
    })
    during.push(await isHighlighted('a2'), await isHighlighted('a3'))
    return '2'
  })

  await $.command.run({ ...RUN, command: 'pin', args: '' })
  expect(during).toEqual([true, false])
  expect(await isHighlighted('a2')).toBe(false)
  expect(JSON.stringify(state.get('pins'))).toContain('middle')
})

test('closing the picker without a pick pins nothing', async ($, on) => {
  const state = seedPicker(on, async () => undefined)
  const ran = await $.command.run({ ...RUN, command: 'pin', args: '' })
  expect(JSON.stringify(ran)).toContain('Cancelled')
  expect(state.get('pins')).toBeUndefined()
})

test('the picker closes with the pressed number or the typed keyword', async ($, on) => {
  const values: unknown[] = []
  on('state.get', (_, e) => ({
    value: {
      value: e.key === 'candidates' ? [{ id: 'a3', preview: 'newest' }, { id: 'a2', preview: 'middle' }] : '',
      version: 1,
    },
  }))
  on('ui.close', (_, e) => {
    values.push(e.value)
    return { value: undefined }
  })
  const ui = await $.ui.mount({ ...PICKER, surface: 'terminal' })
  await ui.press({ key: 'a2' })
  await ui.input({ key: 'query', text: 'oldest' })
  await ui.input({ key: 'query', text: '  ' })
  expect(values).toEqual(['2', 'oldest'])
  await ui.unmount()
})

test('/pin falls back to the question dialog where no pane can be drawn', async ($, on) => {
  const state = seedPicker(on, async () => undefined, false)
  on('ui.close', () => ({ value: undefined }))
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => ({
    result: { questions: e.questions, answers: { [e.questions[0]!.question]: '3: oldest' } },
  }))
  await $.command.run({ ...RUN, command: 'pin', args: '' })
  expect(JSON.stringify(state.get('pins'))).toContain('oldest')
})

const TABLE = [
  '| 方法 | 分かること | 精度 |',
  '| --- | --- | --- |',
  '| **Usage タブ** | インストール数、アクティブ数、継続率、掲載ページの閲覧、バージョン別の利用 | 日次更新 |',
  '| `a \\| b` | 任意 | 非推奨 |',
].join('\n')

async function mountPin($: Engine, on: On, text: string, bodyColumns = 60) {
  on('state.get', () => ({ value: { value: [{ id: 'a', text, pinnedAt: 0 }], version: 1 } }))
  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns }, surface: 'terminal' })
  const markdown = (await ui.findAll({ type: 'Markdown' })).map(found => found.props.text)
  const rules = (await ui.findAll({ type: 'Text', text: /^[┌├└]/ })).map(found => found.text)
  await ui.unmount()
  return { markdown, rules }
}

test('a pinned table is drawn within the pane, cell by cell', async ($, on) => {
  const { markdown, rules } = await mountPin($, on, `before\n\n${TABLE}\n\nafter`)
  expect(rules.map(rule => rule.length)).toEqual([60, 60, 60, 60])
  expect(markdown[0]).toBe('before')
  expect(markdown).toContain('**Usage タブ**')
  expect(markdown).toContain('`a | b`')
  expect(markdown.at(-1)).toBe('after')
})

test('a table too wide for the pane is drawn as records', async ($, on) => {
  const { markdown, rules } = await mountPin($, on, TABLE, 20)
  expect(rules).toEqual([])
  expect(markdown.join('\n')).toContain('**精度:** 非推奨')
})

test('a table inside a code fence stays code', async ($, on) => {
  const fenced = `\`\`\`\n${TABLE}\n\`\`\``
  expect(await mountPin($, on, fenced)).toEqual({ markdown: [fenced], rules: [] })
})

test('the desktop app draws the table itself', async ($, on) => {
  on('state.get', () => ({ value: { value: [{ id: 'a', text: TABLE, pinnedAt: 0 }], version: 1 } }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Markdown' }))?.props.text).toBe(TABLE)
  await ui.unmount()
})
