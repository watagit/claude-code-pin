import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, Register, SessionMessage } from 'claude-code'

import type { Candidate, Pin } from '../types'
import { MESSAGES, configuredLang, resolveLang } from './i18n'
import type { Lang } from './i18n'
import { asInline, asRecords, columnWidths, maxRowLines, splitTables } from './table'
import type { Table } from './table'

const PANE = 'pins'
const TITLE = 'Pinned'
const pinsRef = { plugin: 'pin', key: 'pins' } as const
const pins = atom(pinsRef, [] as Pin[])

const PICKER = 'pin-picker'
const QUERY = 'query'
const candidates = atom({ plugin: 'pin', key: 'candidates' } as const, [] as Candidate[])
const focused = atom({ plugin: 'pin', key: 'focused' } as const, '')

const CANDIDATES = 4
const SCAN = 60

const preview = (text: string, width = 56) => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > width ? `${line.slice(0, width - 1)}…` : line
}

async function save($: EngineInterface, list: Pin[]) {
  await $.state.set(pinsRef, list, { lasts: 'transcript' })
  if (list.length === 0) await $.ui.close({ id: PANE })
}

async function currentPins($: EngineInterface): Promise<Pin[]> {
  const held = await $.state.get(pinsRef)
  return 'value' in held && held.value ? held.value : []
}

// Best effort: a pick must not be lost because the transcript could not scroll.
const reveal = ($: EngineInterface, id: string, block: 'nearest' | 'end') =>
  $.ui.scroll({ to: { requestId: id }, block }).catch(() => undefined)

type Picked = { kind: 'answer'; answer: string } | { kind: 'cancelled' } | { kind: 'unavailable' }

async function pickInPane($: EngineInterface, list: Candidate[], title: string): Promise<Picked> {
  await update($, candidates, () => list)
  try {
    const opened = await $.ui.open({
      id: PICKER,
      title,
      focus: true,
      closeOnEscape: true,
      rows: list.length * 2 + 3,
      wait: true,
    })
    if (!opened.isPlaced) {
      await $.ui.close({ id: PICKER })
      return { kind: 'unavailable' }
    }
    return typeof opened.value === 'string'
      ? { kind: 'answer', answer: opened.value }
      : { kind: 'cancelled' }
  } finally {
    await update($, focused, () => '')
    const newest = list[0]
    if (newest) await reveal($, newest.id, 'end')
  }
}

const JUSTIFY = { left: 'flex-start', center: 'center', right: 'flex-end' } as const

function drawTable({ Box, Text, Markdown }: Elements['terminal'], table: Table, columns: number) {
  const widths = columnWidths(table, columns - table.indent)
  if (!widths) return <Markdown text={asRecords(table)} />

  const rule = (left: string, middle: string, right: string) => (
    <Text>{left + widths.map(width => '─'.repeat(width)).join(middle) + right}</Text>
  )
  const row = (cells: string[], isHeader: boolean) => {
    // Row height is only known once the cells wrap, so each bar is overlong and clipped to its row.
    const lines = Array(maxRowLines(cells, widths)).fill('│').join('\n')
    const bar = () => (
      <Box width={1} flexShrink={0} overflow="hidden">
        <Box position="absolute" top={0} left={0}>
          <Text>{lines}</Text>
        </Box>
      </Box>
    )
    return (
      <Box flexDirection="row">
        {bar()}
        {cells.map((cell, i) => [
          <Box
            width={widths[i]}
            flexShrink={0}
            paddingX={1}
            alignItems="center"
            justifyContent={JUSTIFY[isHeader ? 'center' : (table.align[i] ?? 'left')]}
          >
            {cell === '' ? <Text> </Text> : <Markdown text={asInline(cell)} />}
          </Box>,
          bar(),
        ])}
      </Box>
    )
  }
  return (
    <Box flexDirection="column" marginLeft={table.indent}>
      {rule('┌', '┬', '┐')}
      {row(table.header, true)}
      {table.rows.map(cells => [rule('├', '┼', '┤'), row(cells, false)])}
      {rule('└', '┴', '┘')}
    </Box>
  )
}

export const register: Register = (on, options) => {
  let paneLang: Lang = configuredLang(options) ?? 'en'

  on('session.start', async ($, e, next) => {
    paneLang = await resolveLang($, options)
    const t = MESSAGES[paneLang]
    await $.command.register({ name: 'pin', description: t.pinDescription })
    await $.command.register({ name: 'unpin', description: t.unpinDescription })
    await $.command.register({ name: 'pins', description: t.pinsDescription })
    if ((await currentPins($)).length > 0) {
      void $.ui.open({ id: PANE, title: TITLE })
    }
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    // Leave the stored pins alone: writing here would drop them from the cleared conversation's --resume.
    if (e.reason === 'clear') await $.ui.close({ id: PANE })
    return next(e)
  })

  on('command.run', { command: 'pin' }, async ($, e) => {
    paneLang = await resolveLang($, options)
    const t = MESSAGES[paneLang]
    const read = await $.session.messages({ last: SCAN })
    if ('deny' in read) return { text: t.readFailed }
    const replies = read
      .filter((m: SessionMessage) => m.role === 'assistant' && m.text.trim() !== '')
      .reverse()
    if (replies.length === 0) return { text: t.nothingToPin }

    const pick = (answer: string): SessionMessage | undefined => {
      const n = /^\s*(\d+)\s*$/.exec(answer)
      if (n) return replies[Number(n[1]) - 1]
      const word = answer.trim().toLowerCase()
      return word === '' ? undefined : replies.find(m => m.text.toLowerCase().includes(word))
    }

    let chosen: SessionMessage | undefined
    if (e.args.trim() !== '') {
      chosen = pick(e.args)
    } else {
      const labels = replies.slice(0, CANDIDATES).map((m, i) => `${i + 1}: ${preview(m.text)}`)
      if (labels.length === 1) {
        chosen = replies[0]
      } else {
        const shown = replies
          .slice(0, CANDIDATES)
          .map((m, i) => ({ id: m.uuid ?? `${i + 1}`, preview: preview(m.text) }))
        const picked = await pickInPane($, shown, t.pickerTitle)
        if (picked.kind === 'cancelled') return { text: t.cancelled }
        let answer: string
        try {
          answer =
            picked.kind === 'answer'
              ? picked.answer
              : await $.ui.ask(t.pickQuestion, { options: labels, header: 'Pin' })
        } catch {
          return { text: t.cancelled }
        }
        const index = labels.indexOf(answer)
        chosen = index >= 0 ? replies[index] : pick(answer)
      }
    }
    if (!chosen) return { text: t.notFound }

    const list = await currentPins($)
    const id = chosen.uuid ?? `${Date.now()}`
    if (!list.some(p => p.id === id)) {
      await save($, [...list, { id, text: chosen.text, pinnedAt: Date.now() }])
    }
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: t.pinned(preview(chosen.text, 40)) }
  })

  on('command.run', { command: 'unpin' }, async ($, e) => {
    paneLang = await resolveLang($, options)
    const t = MESSAGES[paneLang]
    const list = await currentPins($)
    if (list.length === 0) return { text: t.noPins }
    if (e.args.trim() === 'all' || list.length === 1) {
      await save($, [])
      return { text: t.unpinnedAll }
    }
    const recent = [...list].reverse().slice(0, CANDIDATES)
    const labels = recent.map((p, i) => `${i + 1}: ${preview(p.text)}`)
    let answer: string
    try {
      answer = await $.ui.ask(t.unpinQuestion, { options: labels, header: 'Unpin' })
    } catch {
      return { text: t.cancelled }
    }
    const target = recent[labels.indexOf(answer)]
    if (!target) return { text: t.pinNotFound }
    await save($, list.filter(p => p.id !== target.id))
    return { text: t.unpinned(preview(target.text, 40)) }
  })

  on('command.run', { command: 'pins' }, async $ => {
    paneLang = await resolveLang($, options)
    const t = MESSAGES[paneLang]
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: t.paneOpened }
  })

  on('ui.focus', { requestId: PICKER }, async ($, e, next) => {
    const moved = await next(e)
    if (moved.deny === undefined) await update($, focused, () => e.element ?? '')
    return moved
  })

  // The engine lets a plugin scroll the transcript from a key press, but not from ui.focus.
  on('ui.key', { requestId: PICKER, key: ['up', 'down'] }, async ($, e, next) => {
    const list = await read($, candidates)
    const current = await read($, focused)
    const index = current === QUERY ? list.length : list.findIndex(c => c.id === current)
    const target = index < 0 ? undefined : list[index + (e.key === 'down' ? 1 : -1)]
    if (!target) return next(e)
    await reveal($, target.id, 'nearest')
    await $.ui.focus({ requestId: PICKER, key: target.id })
    return {}
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if ((await read($, focused)) !== e.requestId) return next(e)
    const { Box } = $.ui.resolve(e)
    return (
      <Box flexDirection="column" backgroundColor="diffAdded">
        {await next(e)}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PICKER }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const t = MESSAGES[paneLang]
    const list = await read($, candidates)
    const close = (value: string) => $.ui.close({ id: PICKER, value })
    return (
      <Box flexDirection="column">
        <Text bold>{t.pickerTitle}</Text>
        {list.map((c, i) => (
          <Button
            key={c.id}
            plain
            hotkey={`${i + 1}`}
            label={c.preview}
            autoFocus={i === 0 ? true : undefined}
            onPress={() => close(`${i + 1}`)}
          />
        ))}
        <Input
          key={QUERY}
          placeholder={t.queryPlaceholder}
          onSubmit={value => {
            if (value.trim() !== '') void close(value)
          }}
        />
        <Text dimColor>{t.pickerHint}</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Markdown } = $.ui.resolve(e)
    // The terminal's Markdown sizes a table to the whole terminal, not to the pane.
    const body = (text: string) => {
      if (e.surface !== 'terminal') return <Markdown text={text} />
      const elements = $.ui.resolve(e)
      return (
        <Box flexDirection="column" rowGap={1}>
          {splitTables(text).map(block =>
            block.kind === 'table' ? drawTable(elements, block, e.props.bodyColumns) : <Markdown text={block.text} />,
          )}
        </Box>
      )
    }
    const list = await read($, pins)
    if (list.length === 0) {
      return (
        <Box flexDirection="column">
          <Text dimColor>{MESSAGES[paneLang].emptyPane}</Text>
        </Box>
      )
    }
    return (
      <Box flexDirection="column" overflowY="scroll">
        {list.map((p, i) => (
          <Box flexDirection="column" marginBottom={1}>
            <Text bold>📌 {i + 1}</Text>
            {body(p.text)}
          </Box>
        ))}
      </Box>
    )
  })
}
