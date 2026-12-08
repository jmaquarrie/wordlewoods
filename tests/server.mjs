import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const base = process.env.WOODS_TEST_URL ?? 'http://127.0.0.1:3100'
async function request(route, body, token, expected = 200) {
  const response = await fetch(base + '/api/woods/' + route,{
    method:body === undefined ? 'GET' : 'POST',
    headers:{...(body instanceof FormData || body === undefined ? {} : {'Content-Type':'application/json'}),
      ...(token ? {'X-Woods-Session':token} : {})},
    body:body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await response.json()
  assert.equal(response.status,expected,JSON.stringify(data))
  return data
}

assert.equal((await request('pin')).configured,false)
const initial = await request('bootstrap')
await request('parent',undefined,undefined,401)
await request('pin',{mode:'setup',pin:'2468',confirmation:'1357'},undefined,400)
const a = await request('pin',{mode:'setup',pin:'2468',confirmation:'2468'})
assert.equal(a.recoveryCode.length,24)
await request('pin',{mode:'enter',pin:'9999'},undefined,401)
const {token} = await request('pin',{mode:'enter',pin:'2468'})
await request('settings',{childName:'Robin',limit:10,sound:false,together:true,pet:'Pip'},token)
const current = await request('bootstrap')
assert.equal(current.settings.pet,'Pip')
assert.equal(current.settings.together,true)
const events = [
  {id:'test-checkpoint000001',kind:'checkpoint',step:2,episode:'bears-cave-01'},
  {id:'test-attempt00000001',kind:'attempt',attempt:{skill:'Blending',item:'sun',graphemes:['s','u','n'],
    correct:true,firstTry:true,hintsUsed:0,responseMs:1,episodeId:'bears-cave-01',sceneIndex:0,timestamp:Date.now()}},
  {id:'test-quest0000000001',kind:'quest',day:'2026-12-08',label:'Look for s on signs.'},
]
await request('events',{generation:current.generation,events})
await request('events',{generation:current.generation,events})
const child = await request('bootstrap')
assert.equal(child.events.length,2)
assert.equal(child.learning.sounds.s,1)
assert.equal((await request('parent',undefined,token)).events.length,3)
const story = JSON.parse(await readFile('public/content/episode-bears-cave-01-bear-hunt.json','utf8'))
story.id = 'test-story'
await request('episode',{action:'draft',id:story.id,episode:story},token)
assert.equal((await request('bootstrap')).episodes.length,0)
await request('episode',{action:'approve',id:story.id},token)
assert.equal((await request('bootstrap')).episodes.length,1)
const sample = await readFile(process.env.WOODS_SAMPLE_WAV || '/workspace/work/sample.wav')
const form = new FormData()
form.set('action','upload')
form.set('audio',new File([sample],'sample.wav',{type:'audio/wav'}))
await request('clip/s',form,token)
assert.equal((await request('bootstrap')).clips.s,undefined)
const approve = new FormData()
approve.set('action','approve')
await request('clip/s',approve,token)
const source = (await request('bootstrap')).clips.s
assert.equal((await fetch(base + source)).status,200)
const owlyClip = new FormData()
owlyClip.set('action','upload')
owlyClip.set('audio',new File([sample],'owly.wav',{type:'audio/wav'}))
await request('clip/owly%3A12345678',owlyClip,token)
await request('clip/owly%3A12345678',approve,token)
assert.ok((await request('bootstrap')).clips['owly:12345678'])
const b = await request('pin',{mode:'change',pin:'1357',previous:'2468',confirmation:'1357'},token)
await request('parent',undefined,token,401)
await request('pin',{mode:'enter',pin:'2468'},undefined,401)
await request('reset',{confirmation:'RESET',recoveryCode:a.recoveryCode},undefined,401)
await request('reset',{confirmation:'RESET',recoveryCode:b.recoveryCode})
await request('parent',undefined,b.token,401)
assert.equal((await request('pin')).configured,false)
const reset = await request('bootstrap')
assert.equal(reset.events.length,0)
assert.equal(reset.episodes.length,0)
assert.equal(Object.keys(reset.clips).length,0)
assert.notEqual(reset.generation,initial.generation)
await request('events',{generation:initial.generation,events},undefined,409)
console.log('PIN setup, verification, change, recovery reset, progress sync, story approval and audio upload passed.')
