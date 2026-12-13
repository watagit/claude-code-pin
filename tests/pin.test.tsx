import type { On, SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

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
