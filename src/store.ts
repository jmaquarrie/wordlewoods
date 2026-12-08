import { useEffect, useSyncExternalStore } from 'react'
import { openDB } from 'idb'
import type { Attempt } from './mastery'
import { episodeSchema, type Episode } from './content'
import { setMuted, setSoundUrls } from './audio'

export type Settings = { childName: string; limit: number; sound: boolean; together?: boolean; pet?: string; relative?: string; food?: string }
export type Sticker = { emoji: string; word: string }
export type Placed = Sticker & { x: number; y: number; size: number }
type EventData =
  | { kind:'sticker'; episode:string; emoji:string; word:string }
  | { kind:'checkpoint'; episode:string; step:number }
  | { kind:'complete'; episode:string }
  | { kind:'attempt'; attempt:Attempt }
  | { kind:'elapsed'; ms:number }
  | { kind:'quest'; day:string; label:string }
  | { kind:'note'; strokes:[number,number][][] }
  | { kind:'story-choice'; episode:string; prompt:string; value:string }
  | { kind:'picture'; items:Placed[]; twilight?:boolean }
export type Event = EventData & { id:string }
export interface Bootstrap {
  generation: string | null; settings:Settings; events:Event[]; episodes:Episode[]; clips:Record<string,string>; learning:{ due:string[]; mastered:string[]; sounds?:Record<string,number> }
}
export type ParentData = {
  settings:Settings; events:Event[]
  clips:{key:string; approved:boolean; url:string}[]
  episodes:{episode:Episode; approved:boolean}[]
}
type Local = Bootstrap & { pending:Event[] }

const initial: Local = {
  generation:null, settings:{childName:'Robin',limit:10,sound:true},
  events:[], episodes:[], clips:{}, learning:{due:[],mastered:[]}, pending:[],
}
let local = initial
const observers = new Set<() => void>()
const subscribe = (fn: () => void) => { observers.add(fn); return () => { observers.delete(fn) } }
const snapshot = () => local
const db = typeof indexedDB === 'undefined' ? undefined : openDB('wordle-woods', 1, {
  upgrade(database) { database.createObjectStore('home') },
}).catch(() => undefined)

function update(value: Local) {
  local = value
  setSoundUrls(value.clips)
  setMuted(!value.settings.sound)
  for (const fn of observers) fn()
  void db?.then(database => database?.put('home', value, 'state')).catch(() => {})
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}
export async function api<T>(path: string, body?: unknown, token?: string): Promise<T> {
  const headers = new Headers()
  if (token) headers.set('X-Woods-Session', token)
  if (body !== undefined && !(body instanceof FormData)) headers.set('Content-Type','application/json')
  const response = await fetch('/api/woods/' + path, {
    cache:'no-store', method:body === undefined ? 'GET' : 'POST', headers,
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await response.json()
  if (!response.ok) throw new ApiError(data.message || 'Please try again.', response.status)
  return data as T
}

let inFlight: Promise<void> | undefined
let resync = false
let ready: Promise<void> | undefined
const cachedAudio = new Set<string>()

async function syncNow() {
  await ready
  const remote = await api<Bootstrap>('bootstrap')
  const generationChanged = local.generation && local.generation !== remote.generation
  if (generationChanged && 'caches' in window) {
    cachedAudio.clear()
    await caches.delete('woods-audio')
  }
  const pending = generationChanged ? [] : local.pending
  const remoteEpisodes = remote.episodes.flatMap(value => {
    const episode = episodeSchema.safeParse(value)
    return episode.success ? [episode.data] : []
  })
  update({ ...remote, pending, episodes:remoteEpisodes })
  while (local.pending.length) {
    const batch = local.pending.slice(0,50)
    await api('events', {generation:remote.generation,events:batch})
    const sent = new Set(batch.map(event => event.id))
    const known = new Set(local.events.map(event => event.id))
    update({ ...local, events:[...local.events,...batch.filter(event => !known.has(event.id))],
      pending:local.pending.filter(event => !sent.has(event.id)) })
  }
  if (navigator.serviceWorker?.controller) {
    for (const url of Object.values(remote.clips)) {
      if (!cachedAudio.has(url)) void fetch(url).then(r => { if (r.ok) cachedAudio.add(url) }).catch(() => {})
    }
  }
}
export function sync() {
  if (inFlight) { resync = true; return inFlight }
  inFlight = syncNow().catch(error => {
    if (error instanceof ApiError && error.status === 409) resync = true
  }).finally(() => {
    inFlight = undefined
    if (resync) { resync = false; void sync() }
  })
  return inFlight
}
function eventId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2,'0')).join('')
}
export function record(event: EventData) {
  update({ ...local, pending:[...local.pending, {...event,id:eventId()}] })
  void sync()
}
export function useHome() {
  useEffect(() => {
    ready ??= db?.then(database => database?.get('home','state')).then(saved => {
      if (saved && local === initial) update(saved as Local)
    }).catch(() => {}) ?? Promise.resolve()
    void sync()
    window.addEventListener('online', sync)
    window.addEventListener('focus', sync)
    const interval = window.setInterval(sync, 45000)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('focus', sync)
      window.clearInterval(interval)
    }
  }, [])
  const home = useSyncExternalStore(subscribe, snapshot)
  const events = new Map([...home.events, ...home.pending].map(event => [event.id,event]))
  return { ...home, events:[...events.values()] }
}
export async function clearLocal() {
  cachedAudio.clear()
  update(initial)
  if ('caches' in window) await caches.delete('woods-audio')
  await sync()
}
