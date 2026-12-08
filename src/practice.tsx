import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowRight, Check, Eraser, House, Send, Sprout } from 'lucide-react'
import { phoneme, utter } from './audio'
import { emoji, shuffle } from './content'
import { oralRounds, soundActions } from './learning'
import { record, type Settings } from './store'
import { go, Hear, ScreenHeader, Stickers } from './ui'

export function Hoot() {
  useEffect(() => { void utter('Shall we listen to some sounds, move together, or meet an alien?') },[])
  return <main className="wrap inner">
    <ScreenHeader title="Play with Hoot" onBack={() => go()}><Hear onClick={() => void utter('Shall we listen to some sounds, move together, or meet an alien?')}/></ScreenHeader>
    <section className="place-hero">
      <img src="/art/hoot.webp" alt=""/><div><h2>Play with sounds</h2><p>Listen, move and help Hoot work things out.</p></div>
    </section>
    <div className="practice-grid">
      {oralRounds.map((round,at) => <button className="activity" key={round.kind} onClick={() => go('oral/'+at)}>
        <span className="activity-icon">{['🤖','🎵','🔎','🦉'][at]}</span><strong>{round.kind}</strong><ArrowRight size={20}/></button>)}
      <button className="activity" onClick={() => go('actions')}><span className="activity-icon">🐍</span><strong>Move with sounds</strong><ArrowRight size={20}/></button>
      <button className="activity" onClick={() => go('aliens')}><span className="activity-icon">👽</span><strong>Alien visitors</strong><ArrowRight size={20}/></button>
    </div>
  </main>
}

type QuizProps = {
  title:string; label:string; answer:string; choices:string[]; instruction:string; sounds?:readonly string[]
  skill:string; episodeId:string; clips:Record<string,string>; count:number; onDone:()=>void; onExit:()=>void;
  alien?:boolean; review?:boolean
}
export function PictureQuiz({title,label,answer,choices,instruction,sounds=[],skill,episodeId,clips,count,onDone,onExit,alien,review}:QuizProps) {
  const [options] = useState(() => shuffle(choices))
  const [error,setError] = useState('')
  const [correct,setCorrect] = useState(false)
  const [busy,setBusy] = useState(false)
  const [alienChoice,setAlienChoice] = useState<string>()
  const errors = useRef(0)
  const hints = useRef(0)
  const started = useRef(Date.now())
  const lock = useRef(false)
  const active = useRef(true)
  const missing = sounds.some(sound => !clips[sound])
  async function prompt() {
    await utter(instruction)
    if (missing) await utter('Ask your grown-up to say the sounds.')
    else for (const sound of sounds) await phoneme(sound)
  }
  useEffect(() => { active.current = true; void prompt(); return () => { active.current = false } },[])
  async function choose(option:string) {
    if (lock.current || correct) return
    lock.current = true
    setBusy(true)
    try {
      const success = option === answer
      record({kind:'attempt',attempt:{skill,item:answer,graphemes:sounds.length ? [...sounds] : review ? [...answer] : [],
        correct:success,firstTry:errors.current === 0,hintsUsed:hints.current,responseMs:Date.now()-started.current,
        episodeId,sceneIndex:0,timestamp:Date.now()}})
      if (success) {
        setCorrect(true)
        const picture = alien ? '👽' : emoji[answer] || '🌟'
        record({kind:'sticker',word:answer,emoji:picture,episode:episodeId})
        await utter(review ? 'You remembered the word!' : alien ? 'You worked out the alien’s name!' : 'You listened carefully!')
      } else {
        errors.current++
        setError(option)
        if (alien) await utter('Listen to the whole name once more.')
        else await utter(review ? 'Look at the word and try the sounds again.' : 'Let’s listen once more.')
        if (active.current && !review) await prompt()
        if (active.current) setError('')
      }
    } finally {
      lock.current = false
      if (active.current) setBusy(false)
    }
  }
  return <main className="wrap inner game">
    <ScreenHeader title={title} onBack={onExit}>
      <Hear onClick={() => {if (!busy) { hints.current++; void prompt() }}}/>
      <Stickers count={count} onClick={() => go('studio')}/>
    </ScreenHeader>
    <section className="panel practice-stage">
      <div className="practice-character">{alien ? '🛸' : <img src="/art/hoot.webp" alt="Hoot"/>}</div>
      <h2>{label}</h2>
      <p>{instruction}</p>
      {review && <div className="review-word" aria-label="Word to read">{answer}</div>}
      {missing && <details className="cue"><summary>Grown-up help</summary>
        <p>Say the pure sounds in order for “{answer}”.</p></details>}
      {correct ? <div className="button-row centre"><button className="primary pulse" disabled={busy} onClick={onDone}><Check/> Next</button></div>
        : alien ? <div className="alien-names">
          <p>Listen to each visitor’s name and pick who matches the word.</p>
          <div className="tiles choices">{options.map((option,at) => <button key={option} className={`tile choice alien-${at} ${alienChoice === option ? 'selected' : ''} ${error === option ? 'wobble' : ''}`}
            aria-label={`Hear alien ${at+1}`} disabled={busy} onClick={() => {
              setAlienChoice(option);void utter(`My name is ${option}.`)
            }}>{['👽','👾','🤖'][at]}</button>)}</div>
          {alienChoice && <button className="primary" disabled={busy} onClick={() => void choose(alienChoice)}>Choose this alien <ArrowRight/></button>}
        </div> : <div className="tiles choices">{options.map(option => <button key={option} className={`tile choice ${error === option ? 'wobble' : ''}`}
          aria-label={option} disabled={busy} onClick={() => void choose(option)}>{emoji[option] || '🌟'}</button>)}</div>}
    </section>
  </main>
}

export function Oral({round,clips,count}: {round:number;clips:Record<string,string>;count:number}) {
  const item = oralRounds[round]
  const skill = ['Oral blending','Rhyme','First sound','Oral blending'][round]
  if (!item) return <Hoot/>
  return <PictureQuiz key={round} title={item.kind} label={item.kind === 'Teach Hoot' ? 'You teach Hoot!' : 'Listen with Hoot'}
    answer={item.answer} choices={[...item.choices]} instruction={item.instruction} sounds={item.sounds} skill={skill} episodeId="hoot"
    clips={clips} count={count} onDone={() => go('hoot')} onExit={() => go('hoot')}/>
}
export function AlienVisit({clips,count}: {clips:Record<string,string>;count:number}) {
  const [at,setAt] = useState(0)
  const word = at === 0 ? 'zop' : 'tib'
  if (at === 2) return <main className="wrap inner"><ScreenHeader title="Alien visitors" onBack={() => go('hoot')}/>
    <section className="ending"><span>🛸</span><h2>The visitors are heading home</h2><p>You sounded out their names.</p>
      <button className="primary" onClick={() => go('hoot')}><House/> Back to Hoot</button></section></main>
  return <PictureQuiz key={at} title="Alien visitors" label="Who landed in the woods?"
    answer={word} choices={at === 0 ? ['zop','zot','pop'] : ['tib','tip','bib']}
    instruction="Read the alien’s name, then listen to each visitor." skill="Alien decoding" episodeId="alien-visit"
    clips={clips} count={count} onDone={() => setAt(at+1)} onExit={() => go('hoot')} alien review/>
}
export function SoundActions({clips}: {clips:Record<string,string>}) {
  const [selected,setSelected] = useState(0)
  const [moving,setMoving] = useState(false)
  const item = soundActions[selected]
  async function copy() {
    if (moving) return
    setMoving(true)
    await utter(item.cue)
    await phoneme(item.sound)
    window.setTimeout(() => setMoving(false),1200)
  }
  return <main className="wrap inner game"><ScreenHeader title="Move with sounds" onBack={() => go('hoot')}/>
    <section className="panel practice-stage"><div className={`motion-character ${moving ? 'wobble' : ''}`}>{item.emoji}</div>
      <h2>{item.title}</h2><p>{item.cue}</p><div className="review-word">{item.sound}</div>
      {!clips[item.sound] && <small>A grown-up can make the pure sound with you.</small>}
      <div className="button-row centre"><button className="primary" disabled={moving} onClick={() => void copy()}>Copy the action</button></div>
      <div className="tiles action-tabs">{soundActions.map((action,at) => <button className="icon-btn" key={action.sound}
        aria-pressed={at === selected} aria-label={action.title} disabled={moving} onClick={() => {
          setSelected(at);void utter(action.cue)
        }}>{action.emoji}</button>)}</div>
    </section>
  </main>
}
export function WordTree({words,settings}: {words:string[];settings:Settings}) {
  return <main className="wrap inner game"><ScreenHeader title="My word tree" onBack={() => go()}/>
    <section className="panel word-tree">
      <div className="tree-icon">{words.length ? '🌳' : '🌱'}</div>
      <h2>Words I can read</h2>
      <p>{words.length ? `Look what’s growing, ${settings.childName}!` : 'A new leaf grows when you remember a word over several days.'}</p>
      <div className="tiles">{words.map(word => <button className="word-leaf" key={word} onClick={() => void utter(`You can read ${word}!`)}>{emoji[word] || <Sprout/>} {word}</button>)}</div>
      <button className="secondary" onClick={() => go()}>Back to the woods</button>
    </section>
  </main>
}
type Point = [number,number]
export function NoteToBear() {
  const [strokes,setStrokes] = useState<Point[][]>([])
  const [sent,setSent] = useState(false)
  const pointer = useRef<number|null>(null)
  function point(event:PointerEvent<SVGSVGElement>):Point {
    const bounds = event.currentTarget.getBoundingClientRect()
    return [Math.round(Math.min(100,Math.max(0,(event.clientX-bounds.left)/bounds.width*100))*10)/10,
      Math.round(Math.min(100,Math.max(0,(event.clientY-bounds.top)/bounds.height*100))*10)/10]
  }
  return <main className="wrap inner game"><ScreenHeader title="A note for bear" onBack={() => go()}/>
    <section className="panel practice-stage"><div className="practice-character"><img src="/art/bear.webp" alt="Bear"/></div>
      <h2>{sent ? 'Your note is on its way' : 'Trace a note to bear'}</h2>
      {sent ? <p>Bear will have a message when you start another story.</p> : <>
        <p>Follow the dots or draw your own picture.</p>
        <svg className="note-trace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Draw your note"
          onPointerDown={event => {
            if (strokes.length >= 30 || pointer.current !== null) return
            event.currentTarget.setPointerCapture(event.pointerId)
            pointer.current = event.pointerId
            const start = point(event)
            setStrokes([...strokes,[start]])
          }} onPointerMove={event => {
            if (pointer.current !== event.pointerId) return
            const next = point(event)
            setStrokes(values => values.map((stroke,index) => index === values.length-1 && stroke.length < 250 ? [...stroke,next] : stroke))
          }} onPointerUp={() => { pointer.current = null }} onPointerCancel={() => { pointer.current = null }}>
          <path d="M 50 72 C 20 53 28 25 42 34 Q 47 36 50 45 Q 58 26 68 36 C 80 50 64 65 50 72" fill="none"
            stroke="#cbab82" strokeDasharray="1.1 2.2" strokeWidth="0.8" strokeLinecap="round"/>
          {strokes.map((stroke,index) => stroke.length === 1
            ? <circle key={index} cx={stroke[0][0]} cy={stroke[0][1]} r=".45" fill="#985539"/>
            : <polyline key={index} points={stroke.map(p => p.join(',')).join(' ')} fill="none" stroke="#985539"
              strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round"/>)}
        </svg>
        <div className="button-row centre">
          <button className="secondary" disabled={!strokes.length} onClick={() => setStrokes([])}><Eraser/> Clear</button>
          <button className="primary" disabled={!strokes.length} onClick={() => {
            record({kind:'note',strokes});setSent(true);void utter('Bear will love reading your note.')
          }}><Send/> Send to bear</button>
        </div>
      </>}
    </section>
  </main>
}
