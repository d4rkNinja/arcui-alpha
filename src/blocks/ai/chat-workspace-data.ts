/** Sample conversation data and scripted replies for the tea desk chat. Replace with your own model, history and respond function. */
export interface ChatSource {
  /** Note title. */
  title: string
  /** Site name shown beside the title. */
  domain: string
  /** Link opened by the citation. */
  url: string
}
export interface ChatTool {
  /** Stable id. */
  id: string
  /** Label while running, such as Searching the tea notes. */
  running: string
  /** Label when finished, such as Searched the tea notes. */
  done: string
  /** Short summary beside the label, such as 4 notes. */
  summary: string
}
export interface ChatModel {
  /** Stable id. */
  id: string
  /** Name shown in the model choice. */
  name: string
  /** One line about the model. */
  note: string
}
export interface ChatVariant {
  /** Message text in the markdown subset: paragraphs, lists, bold, code and [n] citations. */
  text: string
  /** Reasoning shown under the thought line. */
  reasoning?: string
  /** Seconds spent thinking. */
  seconds?: number
  tools?: ChatTool[]
  sources?: ChatSource[]
  /** Id of the model that wrote the reply. */
  model?: string
  status?: 'streaming' | 'done' | 'stopped' | 'error'
  rating?: 'up' | 'down' | null
}
export interface ChatTurn {
  id: string
  role: 'user' | 'assistant'
  /** Versions of this turn. An edit or retry adds one. */
  versions: ChatVariant[]
  /** Index of the version on screen. */
  current: number
}
export interface Chat {
  id: string
  title: string
  turns: ChatTurn[]
}

export const models: ChatModel[] = [
  { id: 'steeple-large', name: 'Steeple Large', note: 'Best for planning a flight' },
  { id: 'steeple-quick', name: 'Steeple Quick', note: 'Fast counter answers' },
  { id: 'caddy-2', name: 'Caddy 2', note: 'Long supplier letters' },
]

export const sampleSources: ChatSource[] = [
  { title: 'Warming the pot before a flight', domain: 'hillside-notes.example', url: 'https://example.com/hillside-notes/warming-the-pot' },
  { title: 'Water temperature by tea family', domain: 'steepline.example', url: 'https://example.com/steepline/water-temperature' },
  { title: 'Reading a second flush', domain: 'leaf-ledger.example', url: 'https://example.com/leaf-ledger/second-flush' },
  { title: 'Labelling lots at the counter', domain: 'counter-notes.example', url: 'https://example.com/counter-notes/lot-labels' },
]

export const sampleQuestion = 'Which water and timing suit the new Assam first flush on tomorrow\'s tasting table?'

const brewAnswer = `Go cooler and shorter than you would for a black tea. First flush leaf is young and turns astringent fast, so pour off early and let the later pours carry the body.

| Pour | Water | Leaf | Time | Note |
| First | 85 C | 3 g per 200 ml | 2 minutes | [1] |
| Second | 90 C | same leaf | 3 minutes | [2] |
| Third | 95 C | same leaf | 4 minutes | [3] |

Put the lot number on each guest card so people can ask for the same leaf again. [4]`

const brewAnswerShort = `Start at 85 C for two minutes and taste before you pour. [1]

| Pour | Water | Time |
| First | 85 C | 2 minutes |
| Second | 90 C | 3 minutes |`

export const sampleReply: ChatVariant = {
  text: brewAnswer,
  reasoning: 'Young first flush leaf releases tannin quickly. Cooler water and a short first pour keep it sweet, and warmer later pours bring back the body.',
  seconds: 4,
  tools: [{ id: 'search', running: 'Checking the cellar notes', done: 'Checked the cellar notes', summary: '4 notes' }],
  sources: sampleSources,
  model: 'steeple-large',
  status: 'done',
  rating: null,
}

/** Scripted, simulated replies. Retry picks the next one. */
export function scriptedReply(prompt: string, attempt: number, model: string): ChatVariant {
  const brew = /brew|steep|assam|flush|oolong|water|minute|tea\b/i.test(prompt)
  if (brew) {
    return { ...sampleReply, text: attempt % 2 ? brewAnswerShort : brewAnswer, seconds: attempt % 2 ? 3 : 4, model, status: 'streaming', rating: null }
  }
  return {
    text: `One way to start on "${prompt.replace(/`/g, '').slice(0, 60)}": name the goal in a sentence, pick the smallest step that moves it, and try that step at the counter before planning more. [1] This reply is a simulated sample, so connect your own model to replace it.`,
    reasoning: 'The question is open ended, so a single small first step fits best.',
    seconds: 2,
    tools: [{ id: 'search', running: 'Checking the cellar notes', done: 'Checked the cellar notes', summary: '1 note' }],
    sources: [sampleSources[0]],
    model,
    status: 'streaming',
    rating: null,
  }
}

export const suggestions = [
  { label: 'Pick water for the Assam first flush', prompt: sampleQuestion },
  { label: 'Revive a flat roasted oolong', prompt: 'Why does my roasted oolong taste flat on the second steep?' },
  { label: 'Order four teas for Saturday', prompt: 'Plan a tasting flight of four teas for Saturday.' },
]

export const sampleHistory: Chat[] = [
  { id: 'h1', title: 'Saturday tasting flight', turns: [{ id: 'h1u', role: 'user', current: 0, versions: [{ text: 'Plan a tasting flight of four teas for Saturday.' }] }, { id: 'h1a', role: 'assistant', current: 0, versions: [{ ...scriptedReply('flight', 0, 'steeple-large'), status: 'done', text: 'Pour from light to bold: a white tea at 80 C, then a green, then a roasted oolong, and finish with a smoked black tea once palates are warm.' }] }] },
  { id: 'h2', title: 'Flat roasted oolong', turns: [] },
]
