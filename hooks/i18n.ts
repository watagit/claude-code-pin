import type { EngineInterface, PluginOptions } from 'claude-code'

export const LANGS = ['en', 'ja'] as const
export type Lang = (typeof LANGS)[number]

export const MESSAGES = {
  en: {
    pinDescription: "Pin one of Claude's messages (/pin [N back | keyword])",
    unpinDescription: 'Unpin messages (/unpin [all])',
    pinsDescription: 'Open the pinned pane',
    readFailed: 'Could not read the conversation.',
    nothingToPin: 'There is no message of Claude\'s to pin.',
    pickQuestion: 'Which message do you want to pin? (Type a number or keyword under Other)',
    pickerTitle: 'Pin which message?',
    pickerHint: '↑↓ to highlight a message · Enter to pin · Esc to cancel',
    queryPlaceholder: 'Number (newest = 1) or keyword',
    cancelled: 'Cancelled.',
    notFound: 'No matching message was found.',
    pinned: (preview: string) => `Pinned: ${preview}`,
    noPins: 'There are no pins.',
    unpinnedAll: 'Removed every pin.',
    unpinQuestion: 'Which pin do you want to remove?',
    pinNotFound: 'No matching pin was found.',
    unpinned: (preview: string) => `Removed: ${preview}`,
    paneOpened: 'Opened the pinned pane.',
    emptyPane: 'No pins yet. Add one with /pin.',
  },
  ja: {
    pinDescription: 'Claude のメッセージをピン留めする（/pin [N 件前 | キーワード]）',
    unpinDescription: 'ピン留めを外す（/unpin [all]）',
    pinsDescription: 'ピン留めペインを開く',
    readFailed: 'メッセージを読めませんでした。',
    nothingToPin: 'ピン留めできるメッセージがありません。',
    pickQuestion: 'どのメッセージをピン留めしますか？（Other に番号やキーワードも可）',
    pickerTitle: 'どのメッセージをピン留めしますか？',
    pickerHint: '↑↓ でメッセージをハイライト · Enter でピン留め · Esc でキャンセル',
    queryPlaceholder: '番号（最新 = 1）またはキーワード',
    cancelled: 'キャンセルしました。',
    notFound: '該当するメッセージが見つかりませんでした。',
    pinned: (preview: string) => `ピン留めしました: ${preview}`,
    noPins: 'ピン留めはありません。',
    unpinnedAll: 'ピン留めをすべて外しました。',
    unpinQuestion: 'どのピン留めを外しますか？',
    pinNotFound: '該当するピン留めが見つかりませんでした。',
    unpinned: (preview: string) => `外しました: ${preview}`,
    paneOpened: 'ピン留めペインを開きました。',
    emptyPane: 'ピン留めはありません。/pin で追加します。',
  },
} satisfies Record<Lang, unknown>

export type Messages = (typeof MESSAGES)['en']

const KANA = /[぀-ヿ]/

function isTypedPrompt(text: string) {
  const trimmed = text.trim()
  return trimmed !== '' && !trimmed.startsWith('/') && !trimmed.includes('<command-')
}

export function configuredLang(options: PluginOptions): Lang | undefined {
  const value = options['language']
  return LANGS.find(lang => lang === value)
}

export async function resolveLang($: EngineInterface, options: PluginOptions): Promise<Lang> {
  const configured = configuredLang(options)
  if (configured) return configured
  const recent = await $.session.messages({ last: 40 })
  if ('deny' in recent) return 'en'
  const lastPrompt = recent.findLast(m => m.role === 'user' && isTypedPrompt(m.text))
  return lastPrompt && KANA.test(lastPrompt.text) ? 'ja' : 'en'
}
