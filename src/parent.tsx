import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { AudioLines, BookOpen, Check, Download, Footprints, LockKeyhole, Mic, Plus, Printer, Settings as SettingsIcon, Square, Sprout, Upload } from 'lucide-react'
import { narrationKey, owlyLines, sampleVoice } from './audio'
import { episodeSchema, forChild, phonics, sayable, type Episode } from './content'
import { bookPages, coachingPhrases, dailyQuest, dayKey, reviewQueue } from './learning'
import { mastery, skills, type Attempt } from './mastery'
import { trimAudio } from './recording'
import { api, ApiError, clearLocal, record, sync, type Event, type ParentData, type Settings } from './store'
import { Picture } from './studio'
import { go, ScreenHeader } from './ui'

type Permission = { token:string; recoveryCode?:string }
const getError = (error:unknown) => error instanceof Error ? error.message : 'Please try again.'
const attemptList = (data:ParentData) => data.events.filter(event => event.kind === 'attempt').map(event => event.attempt)

export function GrownUps({episode}: {episode:Episode}) {
  const [configured,setConfigured] = useState<boolean>()
  const [permission,setPermission] = useState<Permission>()
  const [error,setError] = useState('')
  const [reset,setReset] = useState(false)
  const [loading,setLoading] = useState(false)
  const refresh = () => api<{configured:boolean}>('pin').then(data => setConfigured(data.configured)).catch(e => setError(getError(e)))
  useEffect(() => { void refresh() },[])
  const liveToken = useRef('')
  function authorised(next:Permission) { liveToken.current = next.token; setConfigured(true); setPermission(next) }
  function close() {
    const token = liveToken.current
    if (token) void api('logout',{},token).catch(() => {})
    liveToken.current = ''
    setPermission(undefined)
    void refresh()
  }
  useEffect(() => () => {
    if (liveToken.current) void api('logout',{},liveToken.current).catch(() => {})
  }, [])
  if (permission) return <Dashboard permission={permission} authorised={authorised} lock={close} episode={episode}/>
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setError(''); setLoading(true)
    const fields = new FormData(event.currentTarget)
    try {
      if (reset) {
        await api('reset',{recoveryCode:fields.get('code'),confirmation:fields.get('confirmation')})
        await clearLocal()
        setConfigured(false); setReset(false)
      } else authorised(await api<Permission>('pin',{
        mode:configured ? 'enter' : 'setup',pin:fields.get('pin'),confirmation:fields.get('confirm'),
      }))
    } catch (error) { setError(getError(error)) }
    finally { setLoading(false) }
  }
  return <main className="wrap inner grown">
    <ScreenHeader title="Grown-ups" onBack={() => go()}/>
    <section className="panel pin-panel">
      <div className="parent-insignia"><LockKeyhole size={30}/></div>
      <h2>{reset ? 'Reset the household' : configured ? 'Enter your PIN' : 'Set a grown-up PIN'}</h2>
      <p>{reset ? 'This clears progress, recordings, pictures and the PIN on your server.'
        : configured ? 'Use your four digits to see reading progress and settings.'
        : 'Choose four digits to protect the grown-up area.'}</p>
      {configured !== undefined && <form className="form" onSubmit={submit} key={String(reset)+String(configured)}>
        {reset ? <>
          <label>Recovery code<input name="code" required autoComplete="off"/></label>
          <label>Type RESET to confirm<input name="confirmation" required autoComplete="off"/></label>
        </> : <>
          <PinField name="pin" label="PIN"/>
          {!configured && <PinField name="confirm" label="Confirm PIN"/>}
        </>}
        <button className="primary" disabled={loading}>{loading ? 'Please wait…' : reset ? 'Reset household' : configured ? 'Unlock' : 'Set PIN'}</button>
      </form>}
      {error && <p className="form-message error" role="alert">{error}</p>}
      {configured === undefined && error && <button className="secondary" onClick={() => void refresh()}>Try again</button>}
      {configured && <button className="text-btn" onClick={() => {setReset(!reset);setError('')}}>{reset ? 'Back to PIN' : 'Forgot your PIN?'}</button>}
    </section>
  </main>
}

function PinField({name,label}: {name:string;label:string}) {
  return <label>{label}<input name={name} type="password" inputMode="numeric" pattern="[0-9]{4}"
    autoComplete="off" maxLength={4} minLength={4} required/></label>
}

const tabs = [
  {name:'Progress',icon:Sprout}, {name:'Sounds',icon:AudioLines}, {name:'Stories',icon:BookOpen},
  {name:'Together',icon:Footprints}, {name:'Settings',icon:SettingsIcon},
] as const
type Tab = typeof tabs[number]['name']
function Dashboard({permission, authorised, lock, episode}:{
  permission:Permission;authorised:(p:Permission)=>void;lock:()=>void;episode:Episode
}) {
  const [tab,setTab] = useState<Tab>('Progress')
  const [data,setData] = useState<ParentData>()
  const [message,setMessage] = useState('')
  const [pending,setPending] = useState(false)
  const [recovery,setRecovery] = useState(permission.recoveryCode)
  const token = permission.token
  useEffect(() => {
    let active = true
    void api<ParentData>('parent',undefined,token).then(result => { if (active) setData(result) }).catch(error => {
      if (!active) return
      if (error instanceof ApiError && error.status === 401) lock()
      else setMessage(getError(error))
    })
    return () => { active = false }
  },[token])

  async function perform(action:()=>Promise<unknown>, success:string) {
    if (pending) return
    setPending(true); setMessage('')
    try {
      await action()
      setMessage(success)
      await sync()
      setData(await api<ParentData>('parent',undefined,token))
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) lock()
      else setMessage(getError(error))
    } finally { setPending(false) }
  }
  return <main className="wrap inner grown">
    <ScreenHeader title="Grown-ups" onBack={() => { lock();go() }}>
      <button className="icon-btn" aria-label="Lock grown-ups" onClick={lock}><LockKeyhole/></button>
    </ScreenHeader>
    {recovery && <section className="panel recovery"><strong>Save your recovery code</strong><p>Use it to reset the household if you forget your PIN.</p>
      <code>{recovery}</code><button className="secondary" onClick={() => setRecovery(undefined)}>I’ve saved it</button></section>}
    <nav className="parent-tabs" aria-label="Grown-up sections">
      {tabs.map(({name,icon:Icon}) => <button key={name} aria-current={name === tab ? 'page' : undefined}
        onClick={() => {setTab(name);setMessage('')}}><Icon size={20}/>{name}</button>)}
    </nav>
    {message && <p role="status" className="form-message">{message}</p>}
    {!data ? <p>Loading your dashboard…</p> : <>
      {tab === 'Progress' && <Progress data={data}/>}
      {tab === 'Sounds' && <Sounds data={data} episode={episode} pending={pending} change={(key,action,file) => {
        const request = new FormData()
        request.set('action',action)
        if (file) request.set('audio',file)
        return perform(() => api('clip/'+encodeURIComponent(key),request,token), action === 'upload' ? 'Recording saved for review.' : 'Sound library updated.')
      }}/>}
      {tab === 'Stories' && <Stories episode={episode} data={data} pending={pending}
        change={(action,id,story) => perform(() => api('episode',{action,id,episode:story},token),'Story queue updated.')}/>}
      {tab === 'Together' && <Together episode={episode} data={data} onQuest={() => {
        void perform(async () => {
          if (data.events.some(event => event.kind === 'quest' && event.day === dayKey())) return
          record({kind:'quest',day:dayKey(),label:dailyQuest()})
          await sync()
        },'Today’s home practice is recorded.')
      }}/>}
      {tab === 'Settings' && <Preferences data={data} pending={pending}
        save={settings => perform(() => api('settings',settings,token),'Settings saved.')}
        changePin={async fields => {
          setMessage('')
          try {
            const next = await api<Permission>('pin',{mode:'change',previous:fields.get('previous'),
              pin:fields.get('pin'),confirmation:fields.get('confirm')},token)
            authorised(next);setRecovery(next.recoveryCode);setMessage('PIN changed.')
          } catch (error) { setMessage(getError(error)) }
        }}
        reset={async confirmation => {
          setMessage('')
          try { await api('reset',{confirmation},token); await clearLocal(); lock() }
          catch (error) { setMessage(getError(error)) }
        }}/>}
    </>}
  </main>
}

function Progress({data}: {data:ParentData}) {
  const attempts = attemptList(data)
  const byGrapheme = (sound:string) => attempts.filter(a => a.graphemes.includes(sound) && ['Blending','Spelling','Spaced review'].includes(a.skill))
  const secured = phonics.filter(sound => ['Secure','Mastered'].includes(mastery(byGrapheme(sound)))).length
  const elapsed = data.events.reduce((sum,event) => sum + (event.kind === 'elapsed' ? event.ms : 0),0)
  const read = new Set(attempts.filter(a => a.skill === 'Reading aloud' && a.correct && a.firstTry).map(a => a.item)).size
  const completed = new Set(data.events.filter(event => event.kind === 'complete').map(event => event.episode)).size
  const quests = data.events.filter(event => event.kind === 'quest')
  const due = reviewQueue(attempts)
  const wordLog = [...new Set(attempts.map(a => a.item))].slice(-100).reverse()
  const alien = attempts.filter(a => a.skill === 'Alien decoding')
  const questDays = new Set(quests.map(quest => quest.day))
  const onQuestDay = (a:Attempt) => questDays.has(dayKey(new Date(a.timestamp)))
  const onFollowingDay = (a:Attempt) => questDays.has(dayKey(new Date(a.timestamp - 86400000)))
  const spaced = attempts.filter(a => a.skill === 'Spaced review')
  const practise = attempts.filter(a => ['Blending','Spelling','Spaced review'].includes(a.skill))
  const rate = (list:Attempt[]) => list.length
    ? Math.round(list.filter(a => a.correct && a.firstTry).length/list.length*100) + '%'
    : '—'
  return <div className="progress-dashboard">
    <details className="cue"><summary>Before you play</summary><p>Ask {data.settings.childName} what she thinks bats do at night.</p></details>
    <div className="stats">
      {[[Math.round(elapsed/60000)+' min','Story time'],[completed,'Episodes finished'],[read,'Words read aloud'],[secured,'Graphemes secure']].map(([value,label]) => (
        <div className="panel stat" key={label}><strong>{value}</strong><span>{label}</span></div>
      ))}
    </div>
    <section className="panel"><h2>Letter sounds</h2><p>Evidence from words worked out in blending, spelling and review.</p>
      <div className="heatmap">{phonics.map(sound => {
        const level = mastery(byGrapheme(sound))
        return <span className={`level ${level.toLowerCase().replace(' ','-')}`} key={sound} title={level} aria-label={sound + ', ' + level}>{sound}</span>
      })}</div>
    </section>
    <div className="dashboard-columns">
      <section className="panel"><h2>Skills</h2><div className="table-scroll"><table><thead><tr><th>Skill</th><th>Level</th><th>First try</th></tr></thead>
        <tbody>{[...skills,'Oral blending','Rhyme','First sound','Spaced review'].map(skill => {
          const list = skill === 'Letter sounds' ? attempts.filter(a => ['Blending','Spelling','Spaced review'].includes(a.skill)) : attempts.filter(a => a.skill === skill)
          return <tr key={skill}><td>{skill}</td><td>{mastery(list)}</td><td>{rate(list)}</td></tr>
        })}</tbody></table></div>
      </section>
      <div className="stack">
        <section className="panel"><h2>Alien decoding</h2><p>{alien.length ? `${rate(alien)} first try across ${alien.length} made-up word attempts.` : 'Made-up word attempts will appear here.'}</p></section>
        <section className="panel"><h2>Try this week</h2><p>{due.length ? `Say these familiar words together: ${due.slice(0,4).map(word => word.word).join(', ')}.`
          : 'Take turns naming two things that begin with the same sound.'}</p>
          {attempts.filter(a => !a.correct && a.graphemes.some(g => g === 'b' || g === 'd')).length >= 2 &&
            <p>Mixing up b and d is common at four. Try making a bed shape with your hands, then say “bat” and “dog” together.</p>}
          {elapsed > 20*60000 && <p>Try one short story next time and stop while she still wants to play.</p>}
        </section>
        <section className="panel"><h2>Home practice</h2><p>{questDays.size} {questDays.size === 1 ? 'day' : 'days'} together.</p>
          <p>First-try word answers on quest days {rate(practise.filter(onQuestDay))}. On other days {rate(practise.filter(a => !onQuestDay(a)))}.</p>
          {spaced.length > 0 && <p>First-try recall the day after a quest {rate(spaced.filter(onFollowingDay))}. After other days {rate(spaced.filter(a => !onFollowingDay(a)))}.</p>}
        </section>
      </div>
    </div>
    <section className="panel"><h2>Word history</h2>
      {wordLog.length ? <div className="table-scroll"><table><thead><tr><th>Word</th><th>Practice</th><th>Recent attempts</th></tr></thead>
        <tbody>{wordLog.map(word => {
          const list = attempts.filter(a => a.item === word)
          return <tr key={word}><td>{word}</td><td>{[...new Set(list.map(a => a.skill))].join(', ')}</td>
            <td>{list.slice(-10).map(a => a.correct ? a.firstTry ? '✓' : '·' : '×').join(' ')}</td></tr>
        })}</tbody></table></div> : <p>Play a story or practise with Owly to start a word history.</p>}
    </section>
  </div>
}

function Sounds({data,episode,change,pending}:{
  data:ParentData;episode:Episode;change:(key:string,action:string,file?:File)=>Promise<void>;pending:boolean
}) {
  const [selected,select] = useState('s')
  const [file,setFile] = useState<File>()
  const [url,setUrl] = useState('')
  const [recording,setRecording] = useState(false)
  const [audioError,setError] = useState('')
  const [duration,setDuration] = useState(0)
  const [trim,setTrim] = useState({start:0,end:0})
  const recorder = useRef<MediaRecorder>(null)
  const chosen = useRef(selected)
  const mounted = useRef(true)
  const [mode,setMode] = useState<'sounds'|'words'|'lines'|'owly'>('sounds')
  const lines = useMemo(() => [...new Set([episode,...data.episodes.map(item => item.episode)]
    .flatMap(story => story.scenes.flatMap(scene => [scene.narration,scene.after]))
    .filter(Boolean).map(text => sayable(forChild(text,data.settings.childName))))], [episode,data.episodes,data.settings.childName])
  const dialogue = useMemo(owlyLines,[])
  const speechLines = mode === 'owly' ? dialogue : lines
  const role = mode === 'owly' ? 'owly' : 'narrator'
  const selectedLine = speechLines.find(text => narrationKey(text,role) === selected)
  const targets = useMemo(() => [...new Set([
    ...episode.scenes.flatMap(scene => scene.task.t === 'go' ? [] : [scene.task.w]),
    'cap','cup','bed','pen','dog','cat','pig','bear','hat','zop','tib',
  ])], [episode])
  const current = data.clips.find(clip => clip.key === selected)
  useEffect(() => {
    if (!file) { setUrl(''); return }
    const uri = URL.createObjectURL(file)
    setUrl(uri)
    return () => URL.revokeObjectURL(uri)
  },[file])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (recorder.current?.state === 'recording') recorder.current.stop()
      recorder.current?.stream.getTracks().forEach(track => track.stop())
    }
  },[])
  function choose(key:string) { chosen.current = key; select(key); setFile(undefined);setDuration(0);setError('') }
  async function start() {
    if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') {setError('Recording needs HTTPS and a supported browser. You can still upload a clip.');return}
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:true})
      if (!mounted.current) { stream.getTracks().forEach(t => t.stop());return }
      const active = new MediaRecorder(stream)
      const key = chosen.current
      const chunks:Blob[] = []
      active.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      active.onstop = () => {
        stream.getTracks().forEach(track => track.stop())
        if (!mounted.current) return
        setRecording(false)
        if (key !== chosen.current) return
        const type = active.mimeType.split(';')[0] || 'audio/webm'
        setFile(new File(chunks,'sound.'+(type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'),{type}))
        setDuration(0)
      }
      recorder.current = active
      active.start()
      setRecording(true);setError('')
    } catch (error) { setError(getError(error)) }
  }
  function upload() {
    if (!file) return
    void (async () => {
      try {
        const result = duration > 0 && (trim.start > 0 || trim.end < duration)
          ? await trimAudio(file,trim.start,trim.end) : file
        await change(selected,'upload',result)
      } catch (error) { setError(getError(error)) }
    })()
  }
  const configured = data.clips.filter(clip => clip.approved && !clip.key.includes(':')).length
  return <div className="dashboard-columns sounds-dash">
    <section className="panel"><h2>Voices</h2><p>The narrator tells the story. Owly gives hints and plays the sound games.</p>
      <div className="button-row voice-samples">
        <button className="secondary" onClick={() => void sampleVoice('narrator')}>▶ Hear the narrator</button>
        <button className="secondary" onClick={() => void sampleVoice('owly')}>▶ Hear Owly</button>
      </div><h2>Phonics sounds</h2><p>{configured} approved recordings. Letter sounds play from your recordings.</p>
      <div className="button-row">
        <button className="secondary" disabled={recording} aria-pressed={mode === 'sounds'} onClick={() => {setMode('sounds');choose('s')}}>Sounds</button>
        <button className="secondary" disabled={recording} aria-pressed={mode === 'words'} onClick={() => {setMode('words');choose('word:sun')}}>Whole words</button>
        <button className="secondary" disabled={recording} aria-pressed={mode === 'lines'} onClick={() => {setMode('lines');choose(narrationKey(lines[0]))}}>Narrator lines</button>
        <button className="secondary" disabled={recording || !dialogue.length} aria-pressed={mode === 'owly'} onClick={() => {setMode('owly');choose(narrationKey(dialogue[0],'owly'))}}>Owly lines</button>
      </div>
      {(mode === 'lines' || mode === 'owly') ? <div className="story-line-list">{speechLines.map(text => <button key={text} className="secondary"
        disabled={recording} aria-pressed={selected === narrationKey(text,role)}
        onClick={() => choose(narrationKey(text,role))}>{text}</button>)}</div>
        : <div className="heatmap sound-list">{(mode === 'words' ? targets.map(word => 'word:'+word) : phonics).map(key =>
        <button key={key} className={`level ${selected === key ? 'chosen' : ''} ${data.clips.some(clip => clip.key === key && clip.approved) ? 'secure' : ''}`}
          disabled={recording} onClick={() => choose(key)}>{key.replace('word:','')}</button>)}</div>}
    </section>
    <section className="panel"><h2>{(mode === 'lines' || mode === 'owly') ? 'Record this line' : `Record “${selected.replace('word:','')}”`}</h2>
      <p>{(mode === 'lines' || mode === 'owly') ? selectedLine : mode === 'words' ? 'Say the whole word slowly and naturally.' : 'Say the pure sound once, without adding an “uh” at the end.'}</p>
      {current && <div className="clip-preview"><span>{current.approved ? 'Approved' : 'Awaiting approval'}</span><audio controls src={current.url}/></div>}
      <div className="button-row">
        <button className="secondary" disabled={pending} onClick={() => recording ? recorder.current?.stop() : void start()}>
          {recording ? <Square size={17}/> : <Mic size={19}/>} {recording ? 'Stop' : 'Record'}</button>
        <label className="secondary file-btn"><Upload size={18}/> Upload<input aria-label="Upload audio" type="file" accept="audio/*,.webm,.m4a" disabled={pending || recording}
          onChange={event => {setFile(event.target.files?.[0]);setDuration(0);setError('')}}/></label>
      </div>
      {url && <div className="clip-preview"><audio controls src={url} onLoadedMetadata={event => {
        const seconds = event.currentTarget.duration
        if (Number.isFinite(seconds)) {setDuration(seconds);setTrim({start:0,end:seconds})}
        else if (file) void (async () => {
          const context = new AudioContext()
          try {
            const decoded = await context.decodeAudioData(await file.arrayBuffer())
            setDuration(decoded.duration);setTrim({start:0,end:decoded.duration})
          } catch { /* playback and upload are still available */ }
          finally { await context.close() }
        })()
      }}/>
        {duration > 0 && <div className="form trim">
          <label>Start (s)<input type="number" step=".01" min="0" max={duration} value={trim.start}
            onChange={e => setTrim({...trim,start:e.currentTarget.valueAsNumber || 0})}/></label>
          <label>End (s)<input type="number" step=".01" min="0" max={duration} value={Math.round(trim.end * 100) / 100}
            onChange={e => setTrim({...trim,end:e.currentTarget.valueAsNumber || 0})}/></label>
        </div>}
        <button className="primary" disabled={pending || recording} onClick={upload}>Save recording</button>
      </div>}
      {current && <div className="button-row">
        {!current.approved && <button className="primary" disabled={pending} onClick={() => void change(selected,'approve')}><Check size={18}/> Approve</button>}
        <button className="secondary" disabled={pending} onClick={() => void change(selected,'delete')}>Remove</button>
      </div>}
      {audioError && <p className="form-message error" role="alert">{audioError}</p>}
    </section>
  </div>
}

function PrintButton({title,children}: {title:string;children:React.ReactNode}) {
  const [active,setActive] = useState(false)
  useEffect(() => {
    if (!active) return
    const finish = () => setActive(false)
    window.addEventListener('afterprint',finish,{once:true})
    const frame = requestAnimationFrame(() => window.print())
    return () => { cancelAnimationFrame(frame);window.removeEventListener('afterprint',finish) }
  },[active])
  return <><button className="secondary" onClick={() => setActive(true)}><Printer size={18}/>{title}</button>
    {active && <div className="print-sheet">{children}</div>}</>
}

function MiniBook({episode,name}: {episode:Episode;name:string}) {
  const icons = ['🌾 🐛 🐶','🌙 🪔 🦇','🐻 🥚','🥯 🐻','🐻 🤗 ✨']
  return <div className="mini-book">
    <div className="mini-page"><span aria-hidden="true">📖 🐻</span><h1>{forChild(episode.title,name)}</h1><p>Wordle Woods</p></div>
    {bookPages(episode,name).map((line,index) => <div key={index} className="mini-page">
      <span aria-hidden="true">{icons[index % icons.length]}</span>
      <p>{line.split(/(\[[a-z]+\])/gi).map((part,at) => /^\[.+\]$/.test(part) ? <strong key={at}>{part.slice(1,-1)}</strong> : part)}</p>
      <small>{index+1}</small>
    </div>)}
  </div>
}

function Stories({data,episode,change,pending}: {
  data:ParentData;episode:Episode;change:(action:string,id:string,episode?:Episode)=>Promise<void>;pending:boolean
}) {
  const [draft,setDraft] = useState<Episode>()
  const [message,setMessage] = useState('')
  const [review,setReview] = useState<Episode>()
  const pictures = data.events.filter(event => event.kind === 'picture')
  return <div className="stack">
    <section className="panel"><h2>Story approval</h2><p>Import a story JSON file, read it through, then approve it for the woods.</p>
      <label className="secondary file-btn"><Plus size={19}/> Import episode<input aria-label="Import episode JSON" type="file" accept=".json,application/json" onChange={event => {
        const file = event.target.files?.[0]
        if (!file) return
        setMessage('');setDraft(undefined)
        void file.text().then(text => {setDraft(episodeSchema.parse(JSON.parse(text)))})
          .catch(() => setMessage('This file does not match the episode schema.'))
      }}/></label>
      {message && <p role="alert">{message}</p>}
      {draft && <div className="story-queue-row"><strong>{draft.title}</strong>
        <button className="secondary" onClick={() => setReview(draft)}>Read draft</button>
        <button className="primary" disabled={pending} onClick={() => void change('draft',draft.id,draft).then(() => setDraft(undefined))}>Save as draft</button></div>}
      <div className="story-queue-row"><strong>{forChild(episode.title,data.settings.childName)}</strong><span>Included story</span>
        <button className="secondary" onClick={() => setReview(episode)}>Read</button>
        <PrintButton title="Print mini-book"><MiniBook episode={episode} name={data.settings.childName}/></PrintButton></div>
      {data.episodes.map(item => <div className="story-queue-row" key={item.episode.id}><strong>{item.episode.title}</strong>
        <button className="secondary" onClick={() => setReview(item.episode)}>Read</button>
        <button className="primary" disabled={pending} onClick={() => void change(item.approved ? 'unpublish' : 'approve',item.episode.id)}>
          {item.approved ? 'Unpublish' : 'Approve'}</button>
        <PrintButton title="Print mini-book"><MiniBook episode={item.episode} name={data.settings.childName}/></PrintButton>
      </div>)}
    </section>
    {review && <section className="panel"><h2>{review.title}</h2><button className="text-btn" onClick={() => setReview(undefined)}>Close story</button>
      <ol>{review.scenes.map((scene,index) => <li key={index}>{sayable(scene.narration)} {scene.after}</li>)}</ol>
      <p>{sayable(review.storybook)}</p></section>}
    <section className="panel"><h2>Saved pictures</h2>{pictures.length ? <div className="gallery-grid">
      {pictures.map(picture => <div key={picture.id}><Picture items={picture.items} twilight={picture.twilight}/><PrintButton title="Print picture"><Picture items={picture.items} twilight={picture.twilight}/></PrintButton></div>)}
    </div> : <p>Pictures saved in the sticker studio appear here.</p>}</section>
  </div>
}

function Together({data,episode,onQuest}: {data:ParentData;episode:Episode;onQuest:()=>void}) {
  const quest = dailyQuest()
  const done = data.events.some(event => event.kind === 'quest' && event.day === dayKey())
  return <div className="stack">
    <div className="dashboard-columns">
      <section className="panel"><h2>Before you play</h2><p>Ask {data.settings.childName} what she thinks bats do at night.</p></section>
      <section className="panel"><h2>Today’s home quest</h2><p>{quest}</p>
        <button className="primary" disabled={done} onClick={onQuest}><Check size={18}/>{done ? 'Done today' : 'We did it!'}</button></section>
      <section className="panel"><h2>After the cliffhanger</h2><p>Ask who might live under the bridge and what they might eat.</p>
        <PrintButton title="Print the troll’s note"><h1>A note from under the bridge</h1><p>I am Tom.</p><p>I can hop.</p><p>Can you hop?</p></PrintButton>
      </section>
      <section className="panel"><h2>At bedtime</h2><p>Say back what she says and add one word, like “Yes, a big, furry bear!”</p>
        <PrintButton title="Print mini-book"><MiniBook episode={episode} name={data.settings.childName}/></PrintButton>
      </section>
    </div>
    <section className="panel"><h2>Phrases to keep handy</h2><div className="table-scroll"><table>
      <thead><tr><th>Try</th><th>Avoid</th></tr></thead>
      <tbody>{coachingPhrases.map(([use,avoid]) => <tr key={use}><td>{use}</td><td>{avoid}</td></tr>)}</tbody>
    </table></div></section>
  </div>
}

function Preferences({data,pending,save,changePin,reset}: {
  data:ParentData;pending:boolean;save:(settings:Settings)=>Promise<void>;changePin:(fields:FormData)=>Promise<void>;reset:(confirmation:FormDataEntryValue|null)=>Promise<void>
}) {
  return <div className="dashboard-columns">
    <section className="panel"><h2>Story settings</h2>
      <form className="form" onSubmit={event => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        void save({childName:String(fields.get('name')),limit:Number(fields.get('limit')),sound:fields.has('sound'),together:fields.has('together'),
          pet:String(fields.get('pet')),relative:String(fields.get('relative')),food:String(fields.get('food'))})
      }}>
        <label>Child’s name<input name="name" required maxLength={40} defaultValue={data.settings.childName}/></label>
        <label>Pet’s name<input name="pet" maxLength={40} defaultValue={data.settings.pet}/></label>
        <label>Someone she loves<input name="relative" maxLength={40} placeholder="Grandma" defaultValue={data.settings.relative}/></label>
        <label>Favourite food<input name="food" maxLength={40} defaultValue={data.settings.food}/></label>
        <label>Session length (minutes)<input name="limit" type="number" required min={1} max={60} defaultValue={data.settings.limit}/></label>
        <label className="check-label"><input name="sound" type="checkbox" defaultChecked={data.settings.sound}/> Play narration and sound clips</label>
        <label className="check-label"><input name="together" type="checkbox" defaultChecked={data.settings.together}/> Playing together, with optional grown-up cues</label>
        <button className="primary" disabled={pending}>Save settings</button>
      </form>
      <p><a className="secondary" href="/downloads/wordle-woods-home-server.tar.gz" download><Download size={18}/> Home-server package</a></p>
    </section>
    <div className="stack">
      <section className="panel"><h2>Change PIN</h2><form className="form" onSubmit={event => {
        event.preventDefault();void changePin(new FormData(event.currentTarget))
      }}>
        <PinField name="previous" label="Current PIN"/><PinField name="pin" label="New PIN"/><PinField name="confirm" label="Confirm new PIN"/>
        <button className="secondary">Change PIN</button>
      </form></section>
      <section className="panel"><h2>Reset household</h2><p>This clears all saved progress and recordings.</p>
        <form className="form" onSubmit={event => {
          event.preventDefault();void reset(new FormData(event.currentTarget).get('confirm'))
        }}><label>Type RESET to confirm<input name="confirm" required pattern="RESET"/></label>
          <button className="secondary danger">Reset household</button></form></section>
    </div>
  </div>
}
