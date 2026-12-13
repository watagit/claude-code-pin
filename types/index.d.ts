export type Pin = { id: string; text: string; pinnedAt: number }
export type Candidate = { id: string; preview: string }

declare module 'claude-code' {
  interface PluginState {
    pin: { pins: Pin[]; candidates: Candidate[]; focused: string }
  }
}
