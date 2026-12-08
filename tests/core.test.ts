import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createAudioQueue } from '../src/audio'
import { episodeSchema, spySchema } from '../src/content'
import { initialPhase, nextGuided } from '../src/game'
import { DAY, reviewQueue } from '../src/learning'
import { mastery, type Attempt } from '../src/mastery'

const first = {
  skill:'Blending',item:'sun',graphemes:['s','u','n'],correct:true,firstTry:true,
  hintsUsed:0,responseMs:1300,episodeId:'bears-cave-01',sceneIndex:0,timestamp:1000,
} satisfies Attempt

test('the supplied content validates and a missing seek target fails', async () => {
  const episode = JSON.parse(await readFile('public/content/episode-bears-cave-01-bear-hunt.json','utf8'))
  const rounds = JSON.parse(await readFile('public/content/ispy-rounds.json','utf8'))
  assert.equal(episodeSchema.parse(episode).scenes.length,11)
  assert.ok(spySchema.parse(rounds).rounds.length >= 3)
  episode.scenes.find((scene:{task:{t:string}}) => scene.task.t === 'seek').task.find = 'missing'
  assert.equal(episodeSchema.safeParse(episode).success,false)
})

test('guided words gate a task until the last word is tapped', async () => {
  const episode = episodeSchema.parse(JSON.parse(await readFile('public/content/episode-bears-cave-01-bear-hunt.json','utf8')))
  assert.equal(initialPhase(episode.scenes[7]),'guided')
  assert.equal(initialPhase(episode.scenes[0]),'blend')
  assert.equal(nextGuided(0,2),1)
  assert.equal(nextGuided(1,2),null)
})

test('the last sound finishes before another clip starts', async () => {
  const enqueue = createAudioQueue()
  const ordering:string[] = []
  let release!:()=>void
  const cue = new Promise<void>(resolve => { release = resolve })
  const sound = enqueue(async () => {
    ordering.push('sound started')
    await cue
    ordering.push('sound finished')
  })
  const response = enqueue(() => { ordering.push('response started') })
  await Promise.resolve()
  assert.deepEqual(ordering,['sound started'])
  release()
  await Promise.all([sound,response])
  assert.deepEqual(ordering,['sound started','sound finished','response started'])
})

test('mastery requires eight recent attempts, high first-try recall and spaced fluency', () => {
  const attempts = Array.from({length:8},(_,i) => ({...first,timestamp:first.timestamp+i*1000}))
  assert.equal(mastery([]),'Not yet')
  assert.equal(mastery(attempts.slice(0,7)),'Emerging')
  assert.equal(mastery(attempts),'Secure')
  assert.equal(mastery([...attempts,{...first,timestamp:first.timestamp+3*DAY}]),'Mastered')
  assert.equal(mastery([...attempts,{...first,timestamp:first.timestamp+3*DAY,responseMs:12000}]),'Secure')
})

test('word review returns after one, three and seven days and resets after difficulty', () => {
  const start = first.timestamp
  const review = (day:number,correct=true) => ({...first,skill:'Spaced review',correct,timestamp:start+day*DAY})
  assert.deepEqual(reviewQueue([first],start+DAY-1),[])
  assert.equal(reviewQueue([first],start+DAY)[0].word,'sun')
  assert.equal(reviewQueue([first,review(1)],start+4*DAY)[0].due,start+4*DAY)
  assert.equal(reviewQueue([first,review(1),review(4)],start+11*DAY)[0].due,start+11*DAY)
  assert.equal(reviewQueue([first,review(1,false)],start+2*DAY)[0].due,start+2*DAY)
})

test('the story uses complete bundled narration and Owly has a separate voice', async () => {
  const {bundledVoice, narratorSample, owlySample, narrationKey} = await import('../src/audio')
  const {sayable} = await import('../src/content')
  const episode = episodeSchema.parse(JSON.parse(await readFile('public/content/episode-bears-cave-01-bear-hunt.json','utf8')))
  const narrator = bundledVoice('narrator',narratorSample)
  const owl = bundledVoice('owly',owlySample)
  assert.match(narrator ?? '',/^\/narration\/narrator-/)
  assert.match(owl ?? '',/^\/narration\/owly-/)
  assert.equal(bundledVoice('narrator',owlySample),undefined)
  assert.equal(bundledVoice('owly',narratorSample),undefined)
  assert.notEqual(narrationKey('Hello.'),narrationKey('Hello.','owly'))
  const lines = episode.scenes.flatMap(scene => [
    bundledVoice('narrator',sayable(scene.narration)),
    ...(scene.after ? [bundledVoice('narrator',scene.after)] : []),
    ...(scene.dialogue ? [bundledVoice('owly',scene.dialogue)] : []),
    ...(scene.interaction ? [bundledVoice('owly',scene.interaction.prompt)] : []),
  ])
  assert.ok(lines.every(Boolean))
  for (const url of [narrator,owl,...lines]) {
    assert.ok((await readFile('public' + url)).length > 1024)
  }
})

test('an in-scene action must name a visible actor', async () => {
  const content = JSON.parse(await readFile('public/content/episode-bears-cave-01-bear-hunt.json','utf8'))
  assert.equal(episodeSchema.safeParse(content).success,true)
  content.scenes[3].interaction.actor = 'missing'
  assert.equal(episodeSchema.safeParse(content).success,false)
})
