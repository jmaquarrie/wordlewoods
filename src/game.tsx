import { PictureArt } from './artwork'
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ArrowRight, Check, ChevronRight, House, Play, RotateCcw, Send, Sparkles, Undo2 } from 'lucide-react'
import { hasPhoneme, owly, phoneme, utter, wholeWord } from './audio'
import { actorId, emoji, forChild, sayable, shuffle, type Episode, type Item, type Scene } from './content'
import { record, type Event, type Settings } from './store'
import { bedtimePrompts, bookPages, dayKey } from './learning'
import { SceneActor } from './scene-actor'
import { PictureQuiz } from './practice'
import { go, Hear, ScreenHeader, Stickers } from './ui'

const marks = /\[([a-z]+)\]/gi
const afterQuestion = 'Grown-up, how did the reading go?'
type Phase = 'guided' | 'blend' | 'choices' | 'seek' | 'spell' | 'go' | 'interact' | 'won'

export function initialPhase(scene:Scene):Phase {
  if ([...scene.narration.matchAll(marks)].length) return 'guided'
  return scene.task.t
}
export function nextGuided(index:number, total:number) {
  return index + 1 < total ? index + 1 : null
}

function fly(sticker:string, source:HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const destination = document.querySelector('[data-sticker-counter]')
  if (!destination) return
  const start = source.getBoundingClientRect()
  const end = destination.getBoundingClientRect()
  const element = document.createElement('span')
  element.className = 'flying-sticker'
  element.textContent = sticker
  element.setAttribute('aria-hidden','true')
  element.style.left = `${start.left + start.width / 2}px`
  element.style.top = `${start.top + start.height / 2}px`
  document.body.append(element)
  const animation = element.animate([
    { transform:'translate(-50%, -50%) scale(.75)' },
    { transform:'translate(-50%, -90%) scale(1.4)', offset:.28 },
    { transform:`translate(calc(-50% + ${end.left + end.width / 2 - start.left - start.width / 2}px), calc(-50% + ${end.top + end.height / 2 - start.top - start.height / 2}px)) scale(.35)` },
  ], {duration:640,easing:'ease-in-out'})
  void animation.finished.then(() => element.remove(), () => element.remove())
}

function GuidedLine({text, index, busy, onWord}: {text:string; index:number|null; busy:boolean; onWord:(word:string, at:number, button:HTMLElement)=>void}) {
  const rendered:ReactNode[] = []
  let position = 0
  let count = 0
  for (const found of text.matchAll(marks)) {
    const at = count++
    rendered.push(text.slice(position,found.index))
    rendered.push(<button className={`read-word ${at === index ? 'pulse' : ''} ${index === null || index > at ? 'read' : ''}`}
      key={at} disabled={busy || at !== index} onClick={event => onWord(found[1],at,event.currentTarget)}>{found[1]}</button>)
    position = found.index + found[0].length
  }
  rendered.push(text.slice(position))
  return <>{rendered}</>
}

type SceneProps = {
  scene:Scene; index:number; total:number; episodeId:string; name:string
  advance:()=>void; helper:(callback:()=>void)=>void; spy:boolean; together?:boolean; variation?:string
}
function ScenePlay({scene, index, total, episodeId, name, advance, helper, spy, together, variation}:SceneProps) {
  const task = scene.task
  const units = useMemo(() => task.t === 'go' ? [] : task.units ?? [...task.w], [task])
  const tilePool = useMemo(() => {
    if (task.t !== 'spell' && task.t !== 'seek') return []
    const required = [...new Set(units)]
    const extras = [...new Set(task.tiles ?? [...task.tl,...'msre'])].filter(tile => !required.includes(tile))
    return shuffle([...required, ...extras.slice(0,Math.max(0,6 - required.length))])
  }, [task,units])
  const choices = useMemo(() => task.t === 'blend' ? shuffle(task.o) : [], [task])
  const words = [...scene.narration.matchAll(marks)]
  const [phase, setPhase] = useState<Phase>(() => initialPhase(scene))
  const [guide, setGuide] = useState<number|null>(words.length ? 0 : null)
  const [stone,setStone] = useState(0)
  const [letters,setLetters] = useState<string[]>([])
  const [found,setFound] = useState<Item>()
  const [busy,setBusy] = useState(false)
  const [moving,setMoving] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const [scaffold,setScaffold] = useState(false)
  const [wobble,setWobble] = useState('')
  const lock = useRef(false)
  const active = useRef(true)
  const errors = useRef(0)
  const hints = useRef(0)
  const start = useRef(Date.now())
  const activity = useRef(Date.now())
  const feedback = useRef<number>(undefined)
  const narration = forChild(scene.narration,name)
  const after = forChild(scene.after,name)
  const inScene = (phase === 'won' || phase === 'go' || phase === 'interact') ? scene.interaction : undefined
  const blendPrompt = units.every(hasPhoneme) ? 'Tap the stones to hear the sounds.' : 'Tap each stone. A grown-up can help with the sounds.'
  const instruction = inScene ? inScene.prompt
    : phase === 'guided' ? 'Tap the shining word.'
    : phase === 'blend' ? blendPrompt
    : phase === 'choices' ? 'Which picture matches the sounds?'
    : phase === 'seek' && task.t === 'seek' ? `Find the ${task.find}!`
    : phase === 'spell' && (task.t === 'seek' || task.t === 'spell')
      ? (task.t === 'seek' ? forChild(task.q,name) + ' Spell the answer.' : `Spell ${task.w}.`)
    : phase === 'go' && task.t === 'go' ? task.label
    : after || 'On we go!'
  const clue = useRef(instruction)
  clue.current = instruction

  useEffect(() => {
    active.current = true
    void (async () => {
      await utter(sayable(narration))
      if (!active.current || clue.current !== instruction) return
      if (scene.dialogue) await owly(forChild(scene.dialogue,name))
      if (active.current && clue.current === instruction) await owly(instruction, 'Try the next thing that lights up.')
    })()
    return () => { active.current = false; window.clearTimeout(feedback.current) }
  // The parent remounts a scene when its index changes.
  }, [])

  useEffect(() => {
    const repeat = () => {
      if (lock.current || !active.current) return
      activity.current = Date.now()
      hints.current++
      void owly(clue.current, 'Try the next thing that lights up.')
    }
    helper(repeat)
    const interval = window.setInterval(() => {
      if (Date.now() - activity.current > 10000) repeat()
    },1000)
    return () => { helper(() => {}); window.clearInterval(interval) }
  }, [helper])

  function attempt(skill:string,item:string,correct:boolean,graphemes:string[] = []) {
    record({kind:'attempt',attempt:{
      skill,item,graphemes,correct,firstTry:errors.current === 0,hintsUsed:hints.current,
      responseMs:Date.now() - start.current,episodeId,sceneIndex:index,timestamp:Date.now(),
    }})
  }
  function wobbleItem(item:string) {
    setWobble(item)
    window.clearTimeout(feedback.current)
    feedback.current = window.setTimeout(() => setWobble(''),420)
  }
  async function action(work:()=>Promise<void> | void) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try { await work() } finally {
      lock.current = false
      activity.current = Date.now()
      if (active.current) setBusy(false)
    }
  }
  function award(word:string, source:HTMLElement) {
    const sticker = emoji[word] || scene.items.find(item => item.name === word)?.emoji || '⭐'
    record({kind:'sticker',word,emoji:sticker,episode:episodeId})
    fly(sticker,source)
  }
  async function win(source:HTMLElement) {
    if (!active.current) return
    if (task.t !== 'go') award(task.w,source)
    if (scene.interaction?.kind === 'tap') {
      setPhase('interact')
      await owly(scene.interaction.prompt)
      return
    }
    setPhase('won')
    await utter(after)
    if (active.current && scene.interaction) await owly(scene.interaction.prompt)
  }

  function actInScene() {
    if (!inScene || moving || lock.current) return
    void action(async () => {
      setMoving(true)
      const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600
      await Promise.all([
        new Promise(resolve => window.setTimeout(resolve,duration)),
        phase === 'won' ? Promise.resolve() : utter(after),
      ])
      if (active.current) advance()
    })
  }
  function tapGuided(word:string, at:number, button:HTMLElement) {
    if (phase !== 'guided' || at !== guide) return
    void action(async () => {
      await wholeWord(word,`That word is ${word}.`)
      if (!active.current) return
      award(word,button)
      const next = nextGuided(at,words.length)
      setGuide(next)
      if (next === null) {
        setPhase(task.t)
        if (task.t === 'seek') await owly(`Find the ${task.find}!`, 'Take a good look at the picture.')
        else if (task.t === 'spell') await owly(`Spell ${task.w}.`, 'Tap the letter tiles to spell the word.')
        else if (task.t === 'go') await owly(scene.interaction?.prompt ?? task.label, 'Tap the button to go on.')
        else await owly(blendPrompt)
      }
    })
  }
  function tapStone(segment:string, at:number) {
    if (phase !== 'blend' || at !== stone) return
    void action(async () => {
      await phoneme(segment)
      if (!active.current) return
      setStone(at+1)
      if (at+1 === units.length) {
        setPhase('choices')
        start.current = Date.now()
        await owly('Which picture matches the sounds?')
      }
    })
  }
  function tapChoice(word:string, event:MouseEvent<HTMLButtonElement>) {
    if (phase !== 'choices' || task.t !== 'blend') return
    const button = event.currentTarget
    void action(async () => {
      const correct = word === task.w
      attempt('Blending',task.w,correct,units)
      if (correct) { await win(button); return }
      errors.current++
      wobbleItem(word)
      await owly('Good try. Listen to the sounds once more.')
      for (const segment of units) {
        if (!active.current) return
        await phoneme(segment)
      }
    })
  }
  function tapPicture(item:Item) {
    if (phase !== 'seek' || task.t !== 'seek' || !item.name) return
    void action(async () => {
      const correct = item.name === task.find
      attempt('Finding',task.find,correct)
      if (!correct) {
        errors.current++
        wobbleItem(item.name!)
        await owly('Keep looking. Try another part of the picture.')
        return
      }
      setFound(item)
      setPhase('spell')
      errors.current = 0
      hints.current = 0
      start.current = Date.now()
      await owly(forChild(task.q,name) + ' Spell the answer.', 'Tap the letter tiles to spell the word.')
    })
  }
  function tapTile(segment:string, source:HTMLElement) {
    if (phase !== 'spell' || (task.t !== 'spell' && task.t !== 'seek') || letters.length >= units.length) return
    if (scaffold && segment !== units[letters.length]) return
    void action(async () => {
      const next = [...letters,segment]
      setLetters(next)
      await phoneme(segment)
      if (!active.current || next.length < units.length) return
      const correct = next.every((value,at) => value === units[at])
      attempt('Spelling',task.w,correct,units)
      if (correct) { await win(source); return }
      errors.current++
      wobbleItem('slots')
      await owly('Let’s listen and try it together.')
      for (const sound of units) {
        if (!active.current) return
        await phoneme(sound)
      }
      if (!active.current) return
      setLetters([])
      setScaffold(true)
    })
  }

  const won = phase === 'won'
  const revealed = won || (moving && inScene?.kind === 'tap')
  const items = (revealed ? scene.winItems ?? scene.items : scene.items).filter(item => item.size > 0)
  const visible = items.some(item => item.emoji === '🐶') || episodeId !== 'bears-cave-01' || index < 3
    ? items : [...items,{emoji:'🐶',name:'dog',x:18,y:76,size:52}]
  return <div className="game-scene">
    <div className="progress-dots" aria-label={`Scene ${index+1} of ${total}`}>
      {Array.from({length:total},(_,at) => <i key={at} className={at < index ? 'past' : at === index ? 'current' : ''}/>)}
    </div>
    <div ref={stage} className={`scene-art ${scene.setting ? `setting-${scene.setting}` : ''} ${scene.dimBefore && !revealed ? 'scene-unlit' : ''} ${won ? 'scene-won' : ''}`} style={{backgroundColor:won ? scene.winBackground ?? scene.background : scene.background}}>
      {scene.title && <h2 className="scene-title">{scene.title}</h2>}
      {variation && <div className="scene-variation">{variation}</div>}
      <div className="scene-objects"  style={found && phase === 'spell' ? {transform:'scale(1.45)',transformOrigin:`${found.x}% ${found.y}%`} : undefined}>
        {visible.map((item,at) => {
          const character = actorId(item)
          const isActor = inScene && character === inScene.actor
          const follows = moving && inScene && (inScene.actor === 'child' ? character === 'dog' : inScene.actor === 'dog' && character === 'child')
          const walking = moving && inScene && inScene.kind !== 'tap' && (isActor || follows)
          const x = walking ? inScene.x - (follows ? 12 : 0) : item.x
          const y = walking ? Math.min(84,inScene.y + (follows ? 6 : 0)) : item.y
          const style = { left:x+'%',top:y+'%',fontSize:`clamp(28px,${item.size / 8}vw,${item.size}px)` }
          if (isActor) return <SceneActor key={at} item={item} interaction={inScene} stage={stage}
            moving={moving} disabled={busy || moving} style={style} onAct={actInScene}/>
          return phase === 'seek' && item.name
            ? <button key={at} style={style} className={`scene-object seek-object ${wobble === item.name ? 'wobble' : ''}`}
              aria-label={item.name} disabled={busy} onClick={() => tapPicture(item)}><PictureArt name={item.art ?? item.name} emoji={item.emoji}/></button>
            : <span key={at} style={style} className={`scene-object ${follows ? 'scene-follower' : ''} ${won && task.t === 'seek' && task.w === item.name ? 'wobble' : ''}`}><PictureArt name={item.art ?? item.name} emoji={item.emoji}/></span>
        })}
      </div>
    </div>
    <div className="scene-note">
      <span className="small-hoot" aria-hidden="true"><PictureArt name="hoot"/></span>
      <div className="scene-copy">
        {(won || moving) && after ? after : <><GuidedLine text={narration} index={guide} busy={busy} onWord={tapGuided}/>
          {scene.dialogue && <span className="owly-line">Owly says “{forChild(scene.dialogue,name)}”</span>}</>}
        {(!won || inScene) && !moving && <small aria-live="polite">{instruction}</small>}
      </div>
      <Hear onClick={() => { hints.current++; activity.current = Date.now(); if (busy) return
        if (inScene) void owly(inScene.prompt)
        else if (won) void utter(after)
        else if (scene.dialogue && phase === initialPhase(scene)) void owly(forChild(scene.dialogue,name))
        else void owly(clue.current, 'Try the next thing that lights up.') }}/>
    </div>
    {phase === 'blend' && <div className="tiles stones" aria-label="Sound stones">
      {units.map((segment,at) => <button className={`tile ${at === stone ? 'pulse' : ''} ${at < stone ? 'played' : ''}`}
        disabled={busy || stone !== at} key={at} onClick={() => tapStone(segment,at)}>{segment}</button>)}
    </div>}
    {phase === 'choices' && <div className="tiles choices" aria-label="Picture choices">
      {choices.map(word => <button className={`tile choice ${wobble === word ? 'wobble' : ''}`} key={word}
        aria-label={word} disabled={busy} onClick={event => tapChoice(word,event)}>
        <PictureArt name={word} emoji={emoji[word] || scene.items.find(item => item.name === word)?.emoji || word}/>
      </button>)}
    </div>}
    {phase === 'spell' && <div className="spelling">
      <div className={`tiles slots ${wobble === 'slots' ? 'wobble' : ''}`} aria-label="Spelling slots">
        {units.map((_,at) => <span className={`slot ${letters[at] ? 'filled' : ''}`} key={at}>{letters[at] ?? ''}</span>)}
      </div>
      <div className="tiles" aria-label="Spelling tiles">{tilePool.map(segment => {
        const preferred = scaffold && segment === units[letters.length]
        return <button className={`tile spell-tile ${preferred ? 'pulse' : ''}`} disabled={busy || (scaffold && !preferred)}
          key={segment} onClick={event => tapTile(segment,event.currentTarget)}>{segment}</button>
      })}</div>
      {letters.length > 0 && <button className="secondary" disabled={busy} onClick={() => {
        setLetters(current => current.slice(0,-1)); activity.current = Date.now()
      }}><Undo2 size={20}/> Undo</button>}
    </div>}
    {phase === 'go' && task.t === 'go' && !inScene && <div className="game-action">
      <button className="primary pulse" disabled={busy} onClick={event => {
        const button = event.currentTarget
        if (!after && index+1 === total) advance()
        else void action(() => win(button))
      }}>{task.label} <ChevronRight size={22}/></button>
    </div>}
    {together && <details className="cue" key={won ? 'won' : scaffold ? 'help' : 'wait'}><summary>Grown-up cue</summary>
      <p>{won ? 'Say what she did: “You listened to every sound!”'
        : scaffold && units[0] ? `Give just the first sound in “${task.t === 'go' ? '' : task.w}” and let her finish.`
        : 'Count to five in your head before you help.'}</p></details>}
    {won && !busy && !inScene && <div className="game-action"><button className="primary pulse" onClick={advance}>{spy && index + 1 === total ? 'Finish' : 'Next'} <ArrowRight size={23}/></button></div>}
  </div>
}

function Bedtime({episode,name,together,finish}: {episode:Episode;name:string;together?:boolean;finish:(answer:string)=>void}) {
  const pages = bookPages(episode,name)
  const [page,setPage] = useState(0)
  const line = pages[page]
  const total = [...line.matchAll(marks)].length
  const [index,setIndex] = useState<number|null>(() => total ? 0 : null)
  const [busy,setBusy] = useState(false)
  const lock = useRef(false)
  const lastPage = page === pages.length - 1
  useEffect(() => {
    void utter(page === 0 ? 'Here’s the story of your walk. Can you read the highlighted words?' : sayable(line))
  },[page])
  function next() {
    if (lock.current) return
    setIndex([...pages[page+1].matchAll(marks)].length ? 0 : null)
    setPage(page+1)
  }
  const icons = [['🐛','🐶'],['🏮','🦇'],['🐻','🎩'],['🥚','🥯'],['🌉','🤗']]
  return <section className="bedtime">
    <div className="bedtime-art" aria-hidden="true">{icons[page % icons.length].slice(0,3).map(icon => <span key={icon}><PictureArt emoji={icon}/></span>)}</div>
    <h2>My bedtime story</h2>
    <p><GuidedLine text={line} index={index} busy={busy} onWord={(_,at) => {
      if (lock.current || index !== at) return
      lock.current = true
      setBusy(true)
      void utter('Can you read this word?').then(() => {
        const nextIndex = nextGuided(at,total)
        setIndex(nextIndex); setBusy(false); lock.current = false
        if (nextIndex === null && lastPage) void utter(afterQuestion)
      })
    }}/></p>
    <div className="button-row centre bedside-controls"><Hear label="Hear the story page" onClick={() => void utter(sayable(line))}/>
      <small>Page {page+1} of {pages.length}</small>
      {index === null && !lastPage && <button className="primary pulse" onClick={next}>Next page <ArrowRight/></button>}
    </div>
    {together && <details className="cue" key={page}><summary>Talk about this page</summary>
      <p>{episode.id === 'bears-cave-01' ? forChild(bedtimePrompts[page % bedtimePrompts.length],name) : 'What do you think will happen next?'}</p></details>}
    {index === null && lastPage && <div className="bedtime-review"><h3>How did the reading go?</h3><div className="button-row">
      {['She read them','With help','Not yet'].map(answer => <button key={answer} className={answer === 'She read them' ? 'primary' : 'secondary'}
        onClick={() => { if (!lock.current) { lock.current = true; finish(answer) } }}>{answer}</button>)}
    </div></div>}
  </section>
}

const storyMoments = [
  {after:1,id:'path',title:'Where shall we go?', options:[
    {emoji:'🌳',label:'Under the trees',reply:'The leaves rustle above you.'},
    {emoji:'🌷',label:'Through the flowers',reply:'The flowers nod as you pass.'},
  ]},
  {after:2,id:'dog',title:'What shall we call the dog?', options:[
    {emoji:'🐶',label:'Pip',reply:'Pip wags his tail.'},{emoji:'🐕',label:'Tom',reply:'Tom wags his tail.'},
    {emoji:'🐾',label:'Bob',reply:'Bob wags his tail.'},
  ]},
  {after:3,id:'wonder',title:'What do you think is in the cave?', options:[
    {emoji:'🐻',label:'A bear',reply:'A bear? Let’s peek and see.'},
    {emoji:'🦇',label:'A bat',reply:'A bat? Let’s listen for wings.'},
    {emoji:'🐉',label:'A dragon',reply:'A dragon? Let’s look for tracks.'},
  ]},
  {after:6,id:'feeling',title:'How does the bear feel?', options:[
    {emoji:'😊',label:'Happy',reply:'What makes you think he’s happy?'},
    {emoji:'😮',label:'Surprised',reply:'What might have surprised him?'},
    {emoji:'😴',label:'Sleepy',reply:'How can you tell when someone is sleepy?'},
  ]},
  {after:9,id:'gift',title:'What shall we give the bear?', options:[
    {emoji:'🌷',label:'A flower',reply:'The bear tucks the flower behind his ear.'},
    {emoji:'⭐',label:'A star',reply:'The bear hangs the star over his cave.'},
    {emoji:'💌',label:'A card',reply:'The bear puts your card next to his bed.'},
  ]},
]
type StoryMoment = typeof storyMoments[number]

function StoryChoice({moment, choose, next}: {moment:StoryMoment;choose:(label:string)=>void;next:()=>void}) {
  const [picked,setPicked] = useState<string>()
  const [ready,setReady] = useState(false)
  const locked = useRef(false)
  useEffect(() => { void owly(moment.title) },[moment])
  return <section className="panel practice-stage"><div className="practice-character"><img src={moment.id === 'gift' ? '/art/bear.webp' : '/art/hoot.webp'} alt=""/></div>
    <h2>{moment.title}</h2>
    {picked ? <><p>{moment.options.find(option => option.label === picked)?.reply}</p>
      {moment.id === 'gift' && <p>The bear has a surprise for your studio. Try the twilight background!</p>}
      {ready && <button className="primary pulse" onClick={next}>Next <ArrowRight/></button>}</>
      : <div className="tiles choices story-option">{moment.options.map(option => <button key={option.label} className="tile choice"
        aria-label={option.label} onClick={() => {
          if (locked.current) return
          locked.current = true
          setPicked(option.label);choose(option.label)
          void (async () => {
            await owly(option.reply)
            if (moment.id === 'gift') await owly('The bear has a surprise for your studio. Try the twilight background!')
            setReady(true)
          })()
        }}><PictureArt emoji={option.emoji}/>{moment.id === 'dog' && <small>{option.label}</small>}</button>)}</div>}
  </section>
}

export function Game({episode,rounds,settings,count,initialStep,events=[],due=[],clips={}}:{
  episode?:Episode;rounds?:Scene[];settings:Settings;count:number;initialStep:number;events?:Event[];due?:string[];clips?:Record<string,string>
}) {
  const [scenes] = useState(() => episode?.scenes ?? shuffle(rounds || []).slice(0,3))
  const [step,setStep] = useState(Math.min(initialStep,scenes.length))
  const [done,setDone] = useState(false)
  const [pause,setPause] = useState(false)
  const [moment,setMoment] = useState<StoryMoment>()
  const [choices,setChoices] = useState<Record<string,string>>(() => {
    if (!initialStep) return {}
    return Object.fromEntries(events.flatMap(event => event.kind === 'story-choice' && event.episode === episode?.id
      ? [[event.prompt,event.value]] : []))
  })
  const [reviewWords] = useState(() => episode && !initialStep ? due.slice(0,2) : [])
  const [reviewAt,setReviewAt] = useState(0)
  const [questLine] = useState(() => !initialStep && events.some(event => event.kind === 'quest' && event.day === dayKey())
    && !events.some(event => event.kind === 'story-choice' && event.prompt === 'quest' && event.value === dayKey())
    ? 'Owly heard you practised your sounds at home today!' : '')
  const [note] = useState(() => {
    const latest = events.findLast(event => event.kind === 'note')
    return !initialStep && latest && !events.some(event => event.kind === 'story-choice' && event.prompt === 'note-reply' && event.value === latest.id)
      ? latest : undefined
  })
  const [welcome,setWelcome] = useState(Boolean(episode && (questLine || note || settings.pet || settings.relative || settings.food)))
  const welcomeLine = [
    questLine, note && 'Bear says thank you for the note you made!',
    settings.pet && `Let’s wave to ${settings.pet} before we go.`,
    settings.relative && `We can tell ${settings.relative} about our adventure.`,
    settings.food && `Shall we pack some ${settings.food} for the walk?`,
  ].filter(Boolean).join(' ')
  useEffect(() => {
    if (!welcome || reviewAt < reviewWords.length) return
    if (questLine) void owly(questLine)
    if (note) void owly('Bear says thank you for the note you made!')
    if (settings.pet || settings.relative || settings.food) void owly('All ready? Let’s go and find the bear.')
  },[welcome,reviewAt])
  const pendingChoice = useRef(false)
  const timer = useRef(Date.now())
  const helper = useRef(() => {})
  const [setHelper] = useState(() => (fn:()=>void) => { helper.current = fn })
  const countScene = useRef(step)
  const episodeId = episode?.id ?? 'i-spy'
  const title = episode ? forChild(episode.title,settings.childName) : 'I spy'
  useEffect(() => {
    const started = Date.now()
    return () => {
      const ms = Math.min(3600000,Date.now() - started)
      if (ms >= 1000) record({kind:'elapsed',ms})
    }
  }, [])
  function advance() {
    if (step !== countScene.current || pendingChoice.current) return
    const choice = episode?.id === 'bears-cave-01' ? storyMoments.find(value => value.after === step) : undefined
    if (choice) { pendingChoice.current = true; setMoment(choice); return }
    stepForward()
  }
  function stepForward() {
    pendingChoice.current = false
    setMoment(undefined)
    if (step !== countScene.current) return
    const next = step + 1
    countScene.current = next
    if (episode) record({kind:'checkpoint',episode:episode.id,step:next})
    setStep(next)
    if (next >= scenes.length && !episode) {
      setDone(true)
      void utter('You found them all! Well done!')
    } else if (Date.now() - timer.current >= 60000 * settings.limit) {
      setPause(true)
      void utter('The woods are getting sleepy. Time to head home. The story will be here next time.')
    }
  }
  function finish(answer:string) {
    if (!episode || done) return
    for (const word of [...episode.storybook.matchAll(marks)].map(match => match[1])) {
      record({kind:'attempt',attempt:{skill:'Reading aloud',item:word,correct:answer !== 'Not yet',firstTry:answer === 'She read them',
        hintsUsed:answer === 'With help' ? 1 : 0,responseMs:0,sceneIndex:scenes.length,episodeId,timestamp:Date.now(),graphemes:[]}})
    }
    record({kind:'complete',episode:episode.id})
    record({kind:'sticker',episode:episode.id,word:'bear',emoji:'🐻'})
    setDone(true)
    void utter('You finished the story! You earned a bear sticker.')
  }
  const reviewWord = reviewWords[reviewAt]
  if (reviewWord) {
    const choices = [reviewWord,...shuffle(Object.keys(emoji).filter(word => word !== reviewWord && !['in','lit','not','sad'].includes(word))).slice(0,2)]
    return <PictureQuiz key={reviewAt} title="Remember?" label="A word from another day"
      answer={reviewWord} choices={choices} instruction="Can you remember this word? Tap the picture that matches."
      skill="Spaced review" episodeId={episodeId} clips={clips} count={count} onDone={() => setReviewAt(reviewAt+1)}
      onExit={() => setReviewAt(reviewWords.length)} review/>
  }
  return <main className="wrap inner game">
    <ScreenHeader title={title} onBack={() => go(episode ? 'place/' + episode.place : 'map')}>
      <button className="icon-btn small-hoot" aria-label="Ask Owly for a hint" onClick={() => helper.current()}><PictureArt name="hoot"/></button>
      <Stickers count={count} onClick={() => go('studio')}/>
    </ScreenHeader>
    {welcome ? <section className="panel practice-stage"><div className="practice-character"><img src="/art/hoot.webp" alt=""/></div>
      <h2>Before we set off</h2><p>{welcomeLine}</p><button className="primary pulse" onClick={() => {
        if (questLine) record({kind:'story-choice',episode:episodeId,prompt:'quest',value:dayKey()})
        if (note) record({kind:'story-choice',episode:episodeId,prompt:'note-reply',value:note.id})
        setWelcome(false)
      }}><Play/> Start the story</button></section>
      : moment ? <StoryChoice key={moment.id} moment={moment} choose={label => {
        setChoices(current => ({...current,[moment.id]:label}))
        record({kind:'story-choice',episode:episodeId,prompt:moment.id,value:label})
      }} next={stepForward}/>
      : pause ? <section className="ending"><span aria-hidden="true">🌙</span><h2>The woods are getting sleepy</h2>
      <p>{episode ? 'Your story will be here next time.' : 'Come back to play again.'}</p>
      <button className="primary" onClick={() => go()}><House/> Back to the woods</button></section>
      : done ? <section className="ending"><span aria-hidden="true">{episode ? '🐻' : '🔎'}</span><h2>{episode ? 'You finished the story!' : 'Super spying!'}</h2>
        {episode && <p><Sparkles size={20}/> You earned a bear sticker.</p>}
        {episode?.cliffhanger && <p>{forChild(episode.cliffhanger,settings.childName).split(' Leads into')[0]}</p>}
        <div className="button-row"><button className="primary" onClick={() => go()}><Check/> Back to the woods</button>
          {episode ? <><button className="secondary" onClick={() => go('studio')}><span aria-hidden="true">🎨</span> Sticker studio</button>
            <button className="secondary" onClick={() => go('note')}><Send size={20}/> Write to bear</button></>
            : <button className="secondary" onClick={() => go('spy/' + Date.now())}><RotateCcw/> Play again</button>}</div>
      </section>
      : step >= scenes.length && episode ? <Bedtime episode={episode} name={settings.childName} together={settings.together} finish={finish}/>
      : scenes[step] ? <ScenePlay key={step} scene={scenes[step]} index={step} total={scenes.length}
          episodeId={episodeId} name={settings.childName} advance={advance} helper={setHelper} spy={!episode} together={settings.together}
          variation={step === 2 ? choices.path : step >= 3 && choices.dog ? `🐾 ${choices.dog}` : undefined}/>
      : <section className="ending"><button className="primary" onClick={() => go()}><Play/> Back to the woods</button></section>}
  </main>
}
