import { atom, read } from 'claude-code'
import type { EngineInterface, Register, SessionMessage } from 'claude-code'

import type { Pin } from '../types'
import { MESSAGES, configuredLang, resolveLang } from './i18n'
import type { Lang } from './i18n'

const PANE = 'pins'
const TITLE = 'Pinned'
const pinsRef = { plugin: 'pin', key: 'pins' } as const
const pins = atom(pinsRef, [] as Pin[])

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
        let answer: string
        try {
          answer = await $.ui.ask(t.pickQuestion, {
            options: labels,
            header: 'Pin',
          })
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

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Markdown } = $.ui.resolve(e)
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
            <Markdown text={p.text} />
          </Box>
        ))}
      </Box>
    )
  })
}
