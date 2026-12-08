import narration from './bundled-narration.json'

export function createAudioQueue() {
  let tail = Promise.resolve()
  return (work: () => void | Promise<void>) => {
    const next = tail.then(work)
    tail = next.catch(() => {})
    return tail
  }
}

const enqueue = createAudioQueue()
const soundUrls = new Map<string, string>()
let muted = false
const bundled:Record<string,string> = narration
export function narrationKey(text:string) {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return 'line:' + (hash >>> 0).toString(16).padStart(8,'0')
}
export function setSoundUrls(clips: Record<string, string>) {
  soundUrls.clear()
  for (const [key, url] of Object.entries(clips)) soundUrls.set(key, url)
}
export function setMuted(value: boolean) { muted = value }

function playFile(url: string) {
  return new Promise<void>(resolve => {
    const player = new Audio(url)
    player.addEventListener('ended', () => resolve(), { once: true })
    player.addEventListener('error', () => resolve(), { once: true })
    void player.play().catch(() => resolve())
  })
}
function speak(text: string) {
  return new Promise<void>(resolve => {
    if (!('speechSynthesis' in window)) return resolve()
    const entry = new SpeechSynthesisUtterance(text)
    const voices = speechSynthesis.getVoices().filter(voice => voice.localService)
    const voice = voices.find(v => v.lang === 'en-GB') || voices.find(v => /^en(-|$)/.test(v.lang))
    if (!voice) return resolve()
    entry.voice = voice
    entry.lang = voice.lang
    entry.rate = 0.87
    entry.onend = entry.onerror = () => resolve()
    speechSynthesis.speak(entry)
  })
}

export const utter = (text: string) => enqueue(async () => {
  if (muted || !text) return
  const exactWord = text.toLowerCase().replace(/[.!?]$/, '')
  const spokenWord = /^(?:The word is|My name is) ([a-z]+)[.!?]$/.exec(text)?.[1]
  const clip = soundUrls.get(narrationKey(text)) || soundUrls.get('word:' + (spokenWord || exactWord))
  if (clip) await playFile(clip)
  else if (bundled[text]) await playFile('/narration/' + bundled[text])
  else await speak(text)
})
export const phoneme = (grapheme: string) => enqueue(async () => {
  const clip = soundUrls.get(grapheme)
  if (!muted && clip) await playFile(clip)
})
