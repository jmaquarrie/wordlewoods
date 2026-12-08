import { useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react'
import { ArrowDown, ArrowRight, Footprints } from 'lucide-react'
import { PictureArt } from './artwork'
import type { Interaction, Item } from './content'

type Point = {x:number;y:number}

export function SceneActor({item, interaction, stage, moving, disabled, style, onAct}:{
  item:Item; interaction:Interaction; stage:RefObject<HTMLDivElement|null>
  moving:boolean; disabled:boolean; style:CSSProperties; onAct:()=>void
}) {
  const destination = useRef<HTMLButtonElement>(null)
  const [position,setPosition] = useState<Point>()
  const gesture = useRef<{id:number; origin:Point; moved:boolean} | undefined>(undefined)
  const dragged = useRef(false)
  const drag = interaction.kind === 'drag'

  function begin(event:PointerEvent<HTMLButtonElement>) {
    if (!drag || disabled || !event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragged.current = false
    gesture.current = {id:event.pointerId,origin:{x:event.clientX,y:event.clientY},moved:false}
  }

  function follow(event:PointerEvent<HTMLButtonElement>) {
    const current = gesture.current
    if (!current || current.id !== event.pointerId) return
    if (Math.hypot(event.clientX-current.origin.x,event.clientY-current.origin.y) < 7 && !current.moved) return
    const bounds = stage.current?.getBoundingClientRect()
    if (!bounds?.width || !bounds.height) return
    current.moved = true
    setPosition({
      x:Math.max(5,Math.min(95,100*(event.clientX-bounds.left)/bounds.width)),
      y:Math.max(12,Math.min(88,100*(event.clientY-bounds.top)/bounds.height)),
    })
  }

  function release(event:PointerEvent<HTMLButtonElement>) {
    const current = gesture.current
    if (!current || current.id !== event.pointerId) return
    gesture.current = undefined
    dragged.current = current.moved
    if (!current.moved) return
    const target = destination.current?.getBoundingClientRect()
    const margin = 14
    const inside = target && event.clientX >= target.left-margin && event.clientX <= target.right+margin
      && event.clientY >= target.top-margin && event.clientY <= target.bottom+margin
    setPosition(undefined)
    if (inside) onAct()
  }

  function cancel() {
    if (!gesture.current) return
    gesture.current = undefined
    dragged.current = true
    setPosition(undefined)
  }

  return <>
    {interaction.kind === 'drag' && !moving && <button ref={destination}
      className="scene-destination" style={{left:interaction.x+'%',top:interaction.y+'%'}}
      aria-label={interaction.target} onClick={onAct} disabled={disabled}><ArrowDown size={25}/></button>}
    <button type="button" className={`scene-object scene-actor ${drag ? 'drag-actor' : ''} ${position ? 'held' : ''} ${moving ? 'moving' : ''}`}
      style={position ? {...style,left:position.x+'%',top:position.y+'%'} : style}
      aria-label={interaction.label} disabled={disabled}
      onPointerDown={begin} onPointerMove={follow} onPointerUp={release}
      onPointerCancel={cancel} onLostPointerCapture={cancel}
      onClick={event => {
        if (dragged.current && event.detail > 0) return
        onAct()
      }}>
      <PictureArt name={item.art ?? item.name} emoji={item.emoji}/>
      {!moving && !position && <span className="actor-arrow" aria-hidden="true">
        {interaction.kind === 'tap' ? <span>✦</span> : drag ? <ArrowRight size={15}/> : <Footprints size={15}/>}
      </span>}
    </button>
  </>
}
