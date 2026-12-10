export type Pin = { id: string; text: string; pinnedAt: number }

declare module 'claude-code' {
  interface PluginState {
    pin: { pins: Pin[] }
  }
}
