export type Align = 'left' | 'center' | 'right'
export type Table = { align: Align[]; header: string[]; rows: string[][]; indent: number }
export type Block = { kind: 'markdown'; text: string } | ({ kind: 'table' } & Table)

const MIN_COLUMN = 8
const PADDING = 2

const WIDE =
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Emoji_Presentation}|[\u{20000}-\u{3fffd}]/u

const graphemes = new Intl.Segmenter()

function displayWidth(markdown: string) {
  return textWidth(markdown.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|__|~~|`/g, ''))
}

function textWidth(text: string) {
  let width = 0
  for (const { segment } of graphemes.segment(text)) width += WIDE.test(segment) ? 2 : 1
  return width
}

function splitRow(line: string) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map(cell => cell.trim().replaceAll('\\|', '|'))
}

function parseAlign(line: string): Align[] | undefined {
  if (!line.includes('|')) return undefined
  const cells = splitRow(line)
  if (!cells.every(cell => /^:?-+:?$/.test(cell))) return undefined
  return cells.map(cell => {
    if (!cell.endsWith(':')) return 'left'
    return cell.startsWith(':') ? 'center' : 'right'
  })
}

export function splitTables(text: string): Block[] {
  const lines = text.split('\n')
  const blocks: Block[] = []
  let prose: string[] = []
  let fence: string | undefined

  const flush = () => {
    const joined = prose.join('\n').replace(/^(\s*\n)+|\s+$/g, '')
    if (joined !== '') blocks.push({ kind: 'markdown', text: joined })
    prose = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    const marker = /^\s*(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence !== undefined) {
      if (marker?.[1]?.startsWith(fence) && marker[2]?.trim() === '') fence = undefined
    } else if (marker) {
      fence = marker[1]
    } else if (line.includes('|') && !line.trimStart().startsWith('>')) {
      const align = parseAlign(lines[i + 1] ?? '')
      const header = splitRow(line)
      if (align?.length === header.length) {
        const rows: string[][] = []
        for (i += 2; lines[i]?.includes('|'); i++) {
          const cells = splitRow(lines[i] ?? '')
          rows.push(header.map((_, column) => cells[column] ?? ''))
        }
        i--
        flush()
        blocks.push({ kind: 'table', align, header, rows, indent: line.search(/\S/) })
        continue
      }
    }
    prose.push(line)
  }
  flush()
  return blocks
}

/** Widths include each cell's padding, not the rules between them. Undefined when the columns would be too narrow to read. */
export function columnWidths({ header, rows }: Table, columns: number): number[] | undefined {
  const natural = header.map((_, column) =>
    Math.max(1, ...[header, ...rows].map(row => displayWidth(row[column] ?? ''))),
  )
  let room = columns - (header.length + 1) - header.length * PADDING
  const widths: number[] = []
  const narrowestFirst = natural.map((width, column) => ({ width, column })).sort((a, b) => a.width - b.width)
  for (const [i, { width, column }] of narrowestFirst.entries()) {
    const share = Math.floor(room / (narrowestFirst.length - i))
    if (share < Math.min(width, MIN_COLUMN)) return undefined
    const fitted = Math.min(width, share)
    widths[column] = fitted + PADDING
    room -= fitted
  }
  return widths
}

export function asRecords({ header, rows }: Table) {
  return rows
    .map(row => row.map((cell, i) => `**${(header[i] ?? '').replaceAll('**', '')}:** ${cell}`).join('\n'))
    .join('\n\n')
}

/** An upper bound: two consecutive wrapped lines always hold more than one line's width of text. */
export function maxRowLines(cells: string[], widths: number[]) {
  return Math.max(...cells.map((cell, i) => Math.floor((2 * textWidth(cell)) / ((widths[i] ?? 0) - PADDING)) + 1))
}

/** A cell holds inline markdown only, so a leading `#`, `-` or `>` is text there, not a block. */
export function asInline(cell: string) {
  return cell.replace(/^([-+*>](?=\s|$)|#{1,6}(?=\s|$)|-{3,}$)/, '\\$1')
}
