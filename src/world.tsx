import { PictureArt } from './artwork'
import { ArrowRight, Check, ChevronRight, LockKeyhole, Play, Star, Volume2 } from 'lucide-react'
import { owly } from './audio'
import { forChild, places, type Episode } from './content'
import type { Event, Settings } from './store'
import { Brand, go, Hear, HeroName, ParentLock, ScreenHeader, Stickers } from './ui'

type Home = { settings:Settings; events:Event[]; learning?:{sounds?:Record<string,number>} }
export function finished(events: Event[], episode: string) {
  return events.some(event => event.kind === 'complete' && event.episode === episode)
}
export function checkpoint(events:Event[], episode:string) {
  const latest = events.findLast(event => (event.kind === 'checkpoint' || event.kind === 'complete') && event.episode === episode)
  return latest?.kind === 'checkpoint' ? latest.step : 0
}
export function unlocked(place:typeof places[number], episodes:Episode[], events:Event[], sounds?:Record<string,number>) {
  if (!episodes.some(episode => episode.place === place.id)) return false
  if (!place.unlock) return true
  if (!finished(events,'bears-cave-01')) return false
  const evidence = events.filter(event => event.kind === 'attempt' && event.attempt.correct &&
    event.attempt.firstTry && event.attempt.graphemes.includes(place.unlock))
  return Math.max(sounds?.[place.unlock] ?? 0,evidence.length) >= 3 || episodes.some(episode => episode.place === place.id && finished(events,episode.id))
}
export function World({home, episodes, count, mastered}: {home:Home; episodes:Episode[]; count:number; mastered:number}) {
  const child = home.settings.childName
  const available = episodes.find(episode => !finished(home.events,episode.id) &&
    places.some(place => place.id === episode.place && unlocked(place,episodes,home.events,home.learning?.sounds))) ?? episodes[0]
  const nextPlace = available?.place ?? 'bears-cave'
  return <>
    <header className="topbar"><div className="top-inner">
      <Brand/>
      <div className="toolbar">
        <button className="icon-btn hoot" aria-label="Play with Owly" onClick={() => go('hoot')}><img src="/art/hoot.webp" alt=""/><b>Owly</b></button>
        <Stickers count={count} onClick={() => go('studio')}/>
        <ParentLock/>
      </div>
    </div></header>
    <main className="world wrap">
      <div className="world-heading">
        <div><h1>Explore the woods</h1><p>Pick a place to start your adventure, {child}.</p></div>
        <Hear onClick={() => void owly('Pick a place to start your adventure.')} label="Hear the map instructions"/>
      </div>
      <section className="world-map" aria-label="Woodland map">
        <div className="map-nodes">
          {places.map(place => {
            const open = unlocked(place,episodes,home.events,home.learning?.sounds)
            const next = open && nextPlace === place.id
            const title = `${place.prefix} ${place.key}`
            return <div key={place.id} className={`map-node ${place.tint} ${next ? 'next-place' : ''}`}>
              <button className="landmark" title={open ? title : episodes.some(episode => episode.place === place.id) ? `Learn ${place.unlock} to open` : 'Story coming soon'} aria-label={open ? `Open ${title}` : `${title}, locked`} onClick={() => {
                const message = episodes.some(episode => episode.place === place.id) && place.unlock
                  ? `Learn the ${place.unlock} sound to open this story.` : 'Coming soon.'
                void owly(open ? title + '.' : `${title}. ${message}`, title + '.')
                if (open) go('place/' + place.id)
              }}>
                <img src={`/art/${({ 'bears-cave':'bear', 'trolls-bridge':'bridge', 'dragons-hill':'dragon', 'foxes-den':'fox', 'monkeys-tree':'monkey' })[place.id]}.webp`} alt="" draggable="false"/>
                {!open && <span className="node-lock"><LockKeyhole size={15}/></span>}
                {next && <span className="node-play"><Play size={17} fill="currentColor"/></span>}
              </button>
              <button className="place-title" onClick={() => void owly(open ? title + '.' : `${title}. ${episodes.some(e => e.place === place.id) ? `Learn ${place.unlock} to open.` : 'Coming soon.'}`, title + '.')}>
                <span><HeroName title={title} word={place.key}/></span><Volume2 size={15} aria-hidden="true"/>
              </button>
            </div>
          })}
        </div>
        {available && <button className="map-story" onClick={() => go('play/' + available.id)}>
          <span className="map-story-play"><Play size={26} fill="currentColor"/></span>
          <span><small>{checkpoint(home.events,available.id) ? 'CONTINUE YOUR STORY' : finished(home.events,available.id) ? 'READ IT AGAIN' : 'YOUR NEXT STORY'}</small>
            <strong>{forChild(available.title,child)}</strong></span>
          <ChevronRight size={22} className="map-story-end"/>
        </button>}
      </section>
      <div className="world-activities">
        <button className="activity spy-card" onClick={() => go('spy')}><span className="activity-icon">🔎</span>
          <span><strong>I spy</strong><small>Find hidden things in the woods</small></span><ArrowRight className="activity-arrow" size={21}/></button>
        <button className="activity studio-card" onClick={() => go('studio')}><span className="activity-icon">🎨</span>
          <span><strong>Sticker studio</strong><small>Make a picture with your stickers</small></span><ArrowRight className="activity-arrow" size={21}/></button>
        <button className="activity word-card" onClick={() => go('words')}><span className="activity-icon">🌱</span>
          <span><strong>My word tree</strong><small>{mastered ? `${mastered} ${mastered === 1 ? 'word' : 'words'} growing` : 'See the words you can read'}</small></span><ArrowRight className="activity-arrow" size={21}/></button>
      </div>
    </main>
  </>
}
export function Place({place, home, episodes, count}: {place:typeof places[number]; home:Home; episodes:Episode[]; count:number}) {
  const title = `${place.prefix} ${place.key}`
  const complete = episodes.filter(episode => finished(home.events,episode.id)).length
  const ids = new Set(episodes.map(episode => episode.id))
  const stickers = home.events.filter(event => event.kind === 'sticker' && ids.has(event.episode))
  return <main className="wrap inner">
    <ScreenHeader onBack={() => go()} title={title}><Hear onClick={() => void owly(title + '.')}/><Stickers count={count} onClick={() => go('studio')}/></ScreenHeader>
    <section className="place-hero">
      {place.id === 'bears-cave' ? <img src="/art/bear.webp" alt="" /> : <span aria-hidden="true">{place.emoji}</span>}
      <div><h2>Come on in, {home.settings.childName}!</h2><p>There’s a story waiting for you.</p>
        <Hear label="Hear the welcome" onClick={() => void owly('Come on in. There’s a story waiting for you.')}/></div>
    </section>
    <div className="section-heading"><h2>Story trail</h2><span>{complete} of {episodes.length} complete</span></div>
    <div className="story-trail">{episodes.length ? episodes.map((episode,index) => {
      const done = finished(home.events,episode.id)
      const locked = !unlocked(place,episodes,home.events,home.learning?.sounds) || (index > 0 && !finished(home.events,episodes[index-1].id))
      return <div className="story-card" key={episode.id}>
        <span className="story-number" aria-hidden="true">{done ? <Check/> : locked ? <LockKeyhole/> : place.emoji}</span>
        <span><small>STORY {index+1}</small><strong><HeroName title={forChild(episode.title,home.settings.childName)} word={episode.keyWord}/></strong></span>
        <Hear onClick={() => void owly(episode.id === 'bears-cave-01' ? 'The bear hunt.' : forChild(episode.title,home.settings.childName) + '.', 'Here’s a story to try.')}/>
        {!locked && <button className="primary" onClick={() => go('play/' + episode.id)}><Play size={19} fill="currentColor"/>{done ? 'Play again' : checkpoint(home.events,episode.id) ? 'Continue' : 'Play'}</button>}
      </div>
    }) : <p>More stories are on the way.</p>}</div>
    <section className="shelf"><h2><Star size={23}/> Story stickers</h2>
      <div>{stickers.length ? stickers.map(sticker => sticker.kind === 'sticker' && <button className="icon-btn" key={sticker.id} aria-label={sticker.word} onClick={() => void owly(`That’s ${sticker.word}!`, 'That’s a sticker from your adventure.')}><PictureArt name={sticker.word} emoji={sticker.emoji}/></button>) : <p>Find your first sticker in a story.</p>}</div>
    </section>
  </main>
}
