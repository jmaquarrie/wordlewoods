import voiceLibrary from './bundled-narration.json'

export function createAudioQueue() {
  let tail = Promise.resolve()
  return (work: () => void | Promise<void>) => {
    const next = tail.then(work)
    tail = next.catch(() => {})
    return tail
  }
}

export type Speaker = 'narrator' | 'owly'
type Library = Record<Speaker, Record<string,string>>
const library = voiceLibrary as Library
const enqueue = createAudioQueue()
const soundUrls = new Map<string, string>()
let muted = false

export const narratorSample = 'The sun rose over the trees. You pulled on your boots. Time to find the bear!'
export const owlySample = 'Hello! I’m Owly. Come and play with me.'

export const owlyLines = () => Object.keys(library.owly)

export function narrationKey(text:string,speaker:Speaker = 'narrator') {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return (speaker === 'owly' ? 'owly:' : 'line:') + (hash >>> 0).toString(16).padStart(8,'0')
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

export function bundledVoice(speaker:Speaker,text:string) {
  const file = library[speaker]?.[text.trim()]
  return file ? '/narration/' + file : undefined
}
async function say(speaker:Speaker,text:string,fallback?:string) {
  if (muted || !text.trim()) return
  const clip = soundUrls.get(narrationKey(text,speaker))
  const voice = clip || bundledVoice(speaker,text) || (fallback ? bundledVoice(speaker,fallback) : undefined)
  if (voice) await playFile(voice)
}
export const utter = (text:string, fallback?:string) => enqueue(() => say('narrator',text,fallback))
export const owly = (text:string, fallback?:string) => enqueue(() => say('owly',text,fallback))
export const sampleVoice = (speaker:Speaker) => enqueue(async () => {
  const url = bundledVoice(speaker,speaker === 'owly' ? owlySample : narratorSample)
  if (url) await playFile(url)
})
export const hasPhoneme = (grapheme:string) => soundUrls.has(grapheme)
export const phoneme = (grapheme: string) => enqueue(async () => {
  const clip = soundUrls.get(grapheme)
  if (!muted && clip) await playFile(clip)
})
export const wholeWord = (word:string, sentence:string) => enqueue(async () => {
  const clip = soundUrls.get('word:' + word)
  if (!muted && clip) await playFile(clip)
  else await say('owly',sentence, 'That’s a sticker from your adventure.')
})
