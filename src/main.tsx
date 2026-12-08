import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fredoka'
import '@fontsource/andika/latin-400.css'
import '@fontsource/andika/latin-700.css'
import './styles.css'
import { loadContent } from './content'
import { Game } from './game'
import { GrownUps } from './parent'
import { AlienVisit, Owly, NoteToBear, Oral, SoundActions, WordTree } from './practice'
import { useHome } from './store'
import { Studio } from './studio'
import { go, ScreenHeader } from './ui'
import { checkpoint, Place, unlocked, World } from './world'
import { places } from './content'

function App() {
  const home = useHome()
  const [route,setRoute] = useState(location.hash.slice(1) || 'map')
  const [content,setContent] = useState<Awaited<ReturnType<typeof loadContent>>>()
  const [error,setError] = useState(false)
  useEffect(() => {
    const change = () => {
      setRoute(location.hash.slice(1) || 'map')
      window.scrollTo(0,0)
    }
    window.addEventListener('hashchange',change)
    return () => window.removeEventListener('hashchange',change)
  },[])
  useEffect(() => { void loadContent().then(setContent).catch(() => setError(true)) },[])
  if (!content) return <main className="wrap inner"><ScreenHeader title="Wordle Woods" onBack={() => go()}/>
    <section className="ending"><span aria-hidden="true">🌲</span><p>{error ? 'The story files did not load.' : 'Opening the woods…'}</p>
      {error && <button className="primary" onClick={() => location.reload()}>Try again</button>}</section></main>
  const episodes = [content.episode,...home.episodes]
  const [page,parameter] = route.split('/')
  const count = home.events.filter(event => event.kind === 'sticker').length
  const learning = home.learning ?? {due:[],mastered:[]}
  if (page === 'map') return <World home={home} episodes={episodes} count={count} mastered={learning.mastered.length}/>
  if (page === 'studio') return <Studio events={home.events}/>
  if (page === 'grown-ups') return <GrownUps episode={content.episode}/>
  if (page === 'hoot') return <Owly/>
  if (page === 'oral') return <Oral round={Number(parameter)} clips={home.clips} count={count}/>
  if (page === 'actions') return <SoundActions clips={home.clips}/>
  if (page === 'aliens') return <AlienVisit clips={home.clips} count={count}/>
  if (page === 'words') return <WordTree words={learning.mastered} settings={home.settings}/>
  if (page === 'note') return <NoteToBear/>
  if (page === 'spy') return <Game key={route} rounds={content.rounds} settings={home.settings} count={count} initialStep={0}/>
  if (page === 'place') {
    const place = places.find(place => place.id === parameter)
    if (place) return <Place place={place} home={home} count={count} episodes={episodes.filter(episode => episode.place === place.id)}/>
  }
  if (page === 'play') {
    const episode = episodes.find(episode => episode.id === parameter)
    const place = places.find(place => place.id === episode?.place)
    if (episode && place && unlocked(place,episodes,home.events,learning.sounds)) {
      const placeEpisodes = episodes.filter(item => item.place === place.id)
      const at = placeEpisodes.findIndex(item => item.id === episode.id)
      if (!at || home.events.some(event => event.kind === 'complete' && event.episode === placeEpisodes[at-1].id)) {
        return <Game key={route} episode={episode} settings={home.settings} count={count} initialStep={checkpoint(home.events,episode.id)} events={home.events} due={learning.due} clips={home.clips}/>
      }
    }
  }
  return <World home={home} episodes={episodes} count={count} mastered={learning.mastered.length}/>
}
createRoot(document.getElementById('root')!).render(<App/>)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}) })
}
