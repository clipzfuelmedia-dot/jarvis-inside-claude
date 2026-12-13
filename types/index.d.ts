export type VoiceOn = boolean

// Which look is painted: the arc-reactor command screen, the brain network, or plain Claude.
export type Look = 'full' | 'classic' | 'off'

// The full look's "what's happening" box: a short line, whether Claude is still working, and what the owner last sent.
export type Status = { line: string; busy: boolean; heard: string }

// What the listening orb shows: the wake-word listener's state, the mic level (0-3), and whether Jarvis is talking.
export type Orb = { mic: 'idle' | 'listening' | 'sending' | 'offline'; level: number; isSpeaking: boolean }

declare module 'claude-code' {
  interface PluginState {
    jarvis: { voiceOn: VoiceOn; orb: Orb; look: Look; status: Status }
  }
}
