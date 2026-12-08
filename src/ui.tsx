import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowLeft, LockKeyhole, Star, Trees, Volume2 } from 'lucide-react'

export const go = (path = 'map') => { location.hash = path === 'map' ? '' : path }
export function useRoute() {
  return location.hash.slice(1) || 'map'
}
export function HeroName({ title, word }: {title:string; word:string}) {
  const index = title.toLowerCase().lastIndexOf(word.toLowerCase())
  if (index < 0) return <>{title}</>
  return <>{title.slice(0,index)}<mark>{title.slice(index,index + word.length)}</mark>{title.slice(index + word.length)}</>
}
export function Hear({ onClick, label = 'Hear it again' }: {onClick:() => void; label?:string}) {
  return <button className="icon-btn hear" onClick={onClick} aria-label={label} title={label}><Volume2 size={24}/></button>
}
export function ScreenHeader({onBack, title, children}: { onBack:()=>void; title:string; children?:ReactNode}) {
  return <header className="subhead"><button className="icon-btn" aria-label="Back" onClick={onBack}><ArrowLeft/></button>
    <h1>{title}</h1><div className="sub-actions">{children}</div></header>
}
export function Brand() {
  return <button className="brand" onClick={() => go()} aria-label="Wordle Woods home">
    <span className="brand-mark"><Trees size={26}/></span><span>Wordle <strong>Woods</strong></span>
  </button>
}
export function Stickers({count, onClick}: {count:number; onClick:()=>void}) {
  return <button className="icon-btn sticker-count" data-sticker-counter onClick={onClick}
    aria-label={`Sticker studio, ${count} stickers`}><Star size={24} fill="currentColor"/><b>{count}</b></button>
}
export function ParentLock() {
  const timer = useRef<number>(undefined)
  const stop = () => { window.clearTimeout(timer.current); timer.current = undefined }
  const start = () => {
    if (timer.current) return
    timer.current = window.setTimeout(() => { stop(); go('grown-ups') }, 1000)
  }
  useEffect(() => stop, [])
  return <button className="icon-btn lock-btn" aria-label="Grown-ups, press and hold" title="Grown-ups · press and hold"
    onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
    onKeyDown={e => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); start() }
    }}
    onKeyUp={stop} onBlur={stop}><LockKeyhole size={22}/></button>
}
