import { PictureArt } from './artwork'
import { useRef, useState, type PointerEvent } from 'react'
import { Check, Image, Minus, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { owly, wholeWord } from './audio'
import { record, type Event, type Placed } from './store'
import { go, ScreenHeader } from './ui'

const faces = [
  ['😂','laughing face'],['🤪','silly face'],['😜','cheeky face'],['🥳','party face'],['😎','cool face'],
  ['👻','ghost'],['🤡','clown'],['😱','surprised face'],['🌈','rainbow'],['🦄','unicorn'],
].map(([emoji,word]) => ({emoji,word}))
const clamp = (value:number,min:number,max:number) => Math.max(min,Math.min(max,value))
export function Picture({items,twilight}: {items:Placed[];twilight?:boolean}) {
  return <div className={`picture-board ${twilight ? 'twilight' : ''}`}>{items.map((item,at) => <span className="picture-sticker" key={at} style={{
    left:item.x+'%',top:item.y+'%',fontSize:`clamp(24px,${item.size / 5}cqw,${item.size}px)`,
  }}><PictureArt name={item.word} emoji={item.emoji}/></span>)}</div>
}
export function Studio({events}: {events:Event[]}) {
  const won = events.filter(event => event.kind === 'sticker')
  const tray = [...new Map([...won, ...faces].map(sticker => [sticker.emoji, sticker])).values()]
  const pictures = events.filter(event => event.kind === 'picture')
  const twilightUnlocked = events.some(event => event.kind === 'story-choice' && event.prompt === 'gift')
  const [twilight,setTwilight] = useState(false)
  const [items,setItems] = useState<Placed[]>([])
  const [selected,select] = useState<number|null>(null)
  const [saved,setSaved] = useState(false)
  const [gallery,setGallery] = useState(false)
  const [removeAll,setRemoveAll] = useState(false)
  const drag = useRef<{index:number; x:number; y:number; moved:boolean; pointer:number}|null>(null)
  const board = useRef<HTMLDivElement>(null)

  function move(event:PointerEvent) {
    const gesture = drag.current
    if (!gesture || gesture.pointer !== event.pointerId || !board.current) return
    if (!gesture.moved && Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y) < 6) return
    gesture.moved = true
    const box = board.current.getBoundingClientRect()
    setItems(items => items.map((item,index) => index !== gesture.index ? item : {
      ...item,x:clamp((event.clientX-box.left)/box.width*100,4,96),y:clamp((event.clientY-box.top)/box.height*100,6,94),
    }))
    setSaved(false)
  }
  function talk(item:Placed,element:HTMLElement) {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) element.animate(
      [{rotate:'0deg'},{rotate:'-12deg'},{rotate:'9deg'},{rotate:'0deg'}],{duration:320},
    )
    void wholeWord(item.word,`That’s ${item.word}!`)
  }
  function resize(by:number) {
    setItems(items => items.map((item,index) => index === selected ? {...item,size:clamp(item.size+by,36,160)} : item))
    setSaved(false)
  }
  return <main className="wrap inner studio">
    <ScreenHeader title="Sticker studio" onBack={() => go()}>
      <button className="icon-btn" aria-label="Saved pictures" onClick={() => setGallery(!gallery)}><Image/></button>
    </ScreenHeader>
    {gallery && <section className="panel gallery"><h2>Saved pictures</h2>
      {pictures.length ? <div className="gallery-grid">{[...pictures].reverse().map(picture => <button key={picture.id}
        aria-label="Open saved picture" onClick={() => { setItems(picture.items); setTwilight(Boolean(picture.twilight)); select(null); setSaved(true); setGallery(false) }}><Picture items={picture.items} twilight={picture.twilight}/></button>)}</div>
        : <p>Save a picture to see it here.</p>}
    </section>}
    <div className="studio-layout">
      <div className="studio-main">
        <div className={`picture-board ${twilight ? 'twilight' : ''}`} ref={board} onPointerMove={move} onPointerDown={e => {
          if (e.currentTarget === e.target) select(null)
        }}>
          {items.map((item,index) => <button key={index} className={`picture-sticker ${selected === index ? 'selected' : ''}`}
            aria-label={item.word} style={{left:item.x+'%',top:item.y+'%',fontSize:`clamp(24px,${item.size / 5}cqw,${item.size}px)`}}
            onPointerDown={event => {
              if (drag.current) return
              select(index)
              drag.current = {index,x:event.clientX,y:event.clientY,moved:false,pointer:event.pointerId}
              event.currentTarget.setPointerCapture(event.pointerId)
            }} onPointerUp={event => {
              if (drag.current?.pointer !== event.pointerId) return
              if (!drag.current.moved) talk(item,event.currentTarget)
              drag.current = null
            }} onPointerCancel={() => { drag.current = null }} onClick={event => {
              if (event.detail === 0) { select(index); talk(item,event.currentTarget) }
            }} onKeyDown={event => {
              const arrows:Record<string,[number,number]> = {ArrowLeft:[-3,0],ArrowRight:[3,0],ArrowUp:[0,-3],ArrowDown:[0,3]}
              const delta = arrows[event.key]
              if (delta) {
                event.preventDefault()
                setItems(items => items.map((item,at) => at !== index ? item : {
                  ...item, x:clamp(item.x+delta[0],4,96), y:clamp(item.y+delta[1],6,94),
                }))
                setSaved(false)
              }
            }}><PictureArt name={item.word} emoji={item.emoji}/></button>)}
          {!items.length && <div className="studio-empty">Tap a sticker to start your picture</div>}
        </div>
        <div className="studio-tools">
          {twilightUnlocked && <button className="icon-btn" aria-label="Toggle twilight background" aria-pressed={twilight}
            onClick={() => {setTwilight(!twilight);setSaved(false)}}>🌙</button>}
          <button className="icon-btn" aria-label="Make sticker smaller" disabled={selected === null} onClick={() => resize(-12)}><Minus/></button>
          <button className="icon-btn" aria-label="Make sticker bigger" disabled={selected === null} onClick={() => resize(12)}><Plus/></button>
          <button className="icon-btn" aria-label="Remove sticker" disabled={selected === null} onClick={() => {
            setItems(items => items.filter((_,i) => i !== selected)); select(null); setSaved(false)
          }}><Trash2/></button>
          <button className="icon-btn" aria-label="Start again" disabled={!items.length} onClick={() => setRemoveAll(true)}><RotateCcw/></button>
          <button className="primary save-picture" disabled={!items.length || saved} onClick={() => {
            record({kind:'picture',items,twilight}); setSaved(true); void owly('Picture saved!')
          }}>{saved ? <Check/> : <Save/>}{saved ? 'Saved' : 'Save picture'}</button>
        </div>
        {removeAll && <div className="button-row"><p>Start a new picture?</p>
          <button className="secondary" onClick={() => setRemoveAll(false)}>Keep it</button>
          <button className="primary" onClick={() => {setItems([]);select(null);setRemoveAll(false);setSaved(false)}}>Start again</button>
        </div>}
      </div>
      <aside className="panel sticker-tray"><h2>My stickers</h2>
        <div>{tray.map(sticker => <button key={sticker.emoji} className="icon-btn" aria-label={`Add ${sticker.word}`}
          disabled={items.length >= 40} onClick={() => {
            setItems([...items,{emoji:sticker.emoji,word:sticker.word,size:72,
              x:35+(items.length*13)%30,y:36+(items.length*11)%30}])
            select(items.length); setSaved(false); void wholeWord(sticker.word,`That’s ${sticker.word}!`)
          }}><PictureArt name={sticker.word} emoji={sticker.emoji}/></button>)}</div>
      </aside>
    </div>
  </main>
}
