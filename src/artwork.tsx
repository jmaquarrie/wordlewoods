const sprites: Record<string,string> = {
  child:'child', dog:'dog', bear:'bear', 'bear-cub':'bear-cub', bat:'bat', lamp:'lantern',
  lantern:'lantern', lit:'lantern', bug:'bug', sun:'sun', bus:'bus', cup:'cup', pig:'pig',
  hen:'hen', cat:'cat', hat:'hat', egg:'egg', bun:'bun', hug:'hug', mug:'mug',
  bone:'bone', bridge:'bridge', fox:'fox', dragon:'dragon', hoot:'hoot',
}
const symbolNames:Record<string,string> = {
  '👧':'child','🐶':'dog','🐕':'dog','🐾':'dog','🐻':'bear','🦇':'bat','🏮':'lamp','🪔':'lamp',
  '🐛':'bug','☀️':'sun','🚌':'bus','☕':'cup','🐷':'pig','🐔':'hen','🐱':'cat','🎩':'hat',
  '🥚':'egg','🥯':'bun','🤗':'hug','🍵':'mug','🦴':'bone','🌉':'bridge','🦉':'hoot','🐉':'dragon',
}
export function PictureArt({name,emoji}:{name?:string;emoji?:string}) {
  const sprite = (name && sprites[name]) || (emoji && sprites[symbolNames[emoji]])
  if (!sprite) return <span aria-hidden="true">{emoji}</span>
  const folder = ['bridge','fox','dragon','monkey','bear','hoot'].includes(sprite) ? '' : 'story/'
  return <img className="picture-art" src={`/art/${folder}${sprite}.webp`} alt="" draggable={false}/>
}
