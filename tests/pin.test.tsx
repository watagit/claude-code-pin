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
