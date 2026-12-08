import { z } from 'zod'

const word = z.string().regex(/^[a-z]+$/).max(24)
const colour = z.string().regex(/^#[0-9a-f]{6}$/i)
const item = z.object({
  art: z.string().regex(/^[a-z][a-z-]{0,35}$/).optional(), emoji: z.string().min(1).max(30), name: z.string().min(1).max(60).optional(),
  x: z.number().min(0).max(100), y: z.number().min(0).max(100), size: z.number().min(0).max(220),
})
const spelling = { w: word, tl: z.string().regex(/^[a-z]+$/).max(24), units: z.array(word).optional(), tiles: z.array(word).max(12).optional() }
const task = z.discriminatedUnion('t', [
  z.object({ t: z.literal('go'), label: z.string().min(1).max(70) }),
  z.object({ t: z.literal('blend'), w: word, o: z.array(word).length(3), units: z.array(word).optional() }),
  z.object({ t: z.literal('spell'), ...spelling }),
  z.object({ t: z.literal('seek'), find: z.string().min(1).max(60), q: z.string().min(1).max(220), ...spelling }),
]).superRefine((task, ctx) => {
  if (task.t === 'go') return
  if (task.units && (!task.units.length || task.units.join('') !== task.w)) {
    ctx.addIssue({ code: 'custom', message: 'Graphemes must spell the target word.' })
  }
  if (task.t === 'blend' && (!task.o.includes(task.w) || new Set(task.o).size !== 3)) {
    ctx.addIssue({ code: 'custom', message: 'Provide three distinct choices including the target.' })
  }
})
const actionCopy = {
  actor: z.string().min(1).max(60),
  label: z.string().min(1).max(100),
  prompt: z.string().min(1).max(180),
}
const destination = { x: z.number().min(10).max(90), y: z.number().min(20).max(85) }
const interaction = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('walk'), ...actionCopy, ...destination }),
  z.object({ kind: z.literal('drag'), ...actionCopy, ...destination, target: z.string().min(1).max(70) }),
  z.object({ kind: z.literal('tap'), ...actionCopy }),
])
export const actorId = (item:{art?:string;name?:string}) => item.name ?? item.art
const scene = z.object({
  dimBefore: z.boolean().optional(), title: z.string().min(1).max(70).optional(), dialogue: z.string().min(1).max(220).optional(),
  setting: z.enum(['bedroom','meadow','cave','entrance','river']).optional(),
  background: colour, winBackground: colour.optional(),
  items: z.array(item).min(1).max(24), winItems: z.array(item).max(24).optional(),
  narration: z.string().min(1).max(500), after: z.string().max(500), task, interaction: interaction.optional(),
}).refine(({ task, items }) => task.t !== 'seek' || items.some(item => item.name === task.find && item.size > 0), {
  message: 'A seek scene must include its visible target.',
}).refine(({interaction,task,items,winItems}) => {
  if (!interaction) return true
  const visible = task.t === 'go' || interaction.kind === 'tap' ? items : winItems ?? items
  return visible.filter(item => actorId(item) === interaction.actor && item.size > 0).length === 1
}, {
  path:['interaction','actor'], message:'An in-scene action needs exactly one visible actor.',
})
export const places = [
  { id:'bears-cave', prefix:"The bear’s", key:'cave', emoji:'🐻', tint:'apricot', unlock:'' },
  { id:'trolls-bridge', prefix:'The troll under the', key:'bridge', emoji:'🌉', tint:'blue', unlock:'sh' },
  { id:'dragons-hill', prefix:'The dragon on the', key:'hill', emoji:'🐉', tint:'lilac', unlock:'ch' },
  { id:'foxes-den', prefix:'The fox in the', key:'den', emoji:'🦊', tint:'peach', unlock:'th' },
  { id:'monkeys-tree', prefix:'The monkey in the', key:'tree', emoji:'🐒', tint:'mint', unlock:'ng' },
] as const
export const episodeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/).min(1).max(60),
  place: z.enum(['bears-cave','trolls-bridge','dragons-hill','foxes-den','monkeys-tree']),
  title: z.string().min(1).max(100), keyWord: word,
  scenes: z.array(scene).min(1).max(20),
  storybook: z.string().min(1).max(2500).refine(text => /\[[a-z]+\]/i.test(text), 'Highlight at least one recap word.'),
  cliffhanger: z.string().max(300),
})
export const spySchema = z.object({ rounds: z.array(scene).min(3).max(100) })
export type Episode = z.infer<typeof episodeSchema>
export type Scene = z.infer<typeof scene>
export type Item = z.infer<typeof item>
export type Task = z.infer<typeof task>
export type Interaction = z.infer<typeof interaction>

export const emoji: Record<string, string> = {
  sun:'☀️', bus:'🚌', cup:'☕', bug:'🐛', pig:'🐷', hen:'🐔', dog:'🐶', in:'🚪',
  lit:'🪔', bat:'🦇', cat:'🐱', hat:'🎩', egg:'🥚', bun:'🥯', hug:'🤗', mug:'🍵',
  not:'✨', sad:'😢', cap:'🧢', bed:'🛏️', pen:'🖊️', bear:'🐻', fox:'🦊', tree:'🌳',
}
export const phonics = 's a t p i n m d g o c k ck e u r h b f ff l ll ss j v w x y z zz qu ch sh th ng ai ee igh oa oo ar or ur ow oi ear air ure er'.split(' ')
export const sayable = (text: string) => text.replace(/\[([a-z]+)\]/gi, '$1')
export const forChild = (text: string, child: string) => text.replace(/\{childName\}|\bRobin\b/g, () => child)
export function shuffle<T>(values: readonly T[]) {
  const copy = [...values]
  for (let i = copy.length - 1; i > 0; i--) {
    const index = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[index]] = [copy[index], copy[i]]
  }
  return copy
}

export async function loadContent() {
  const get = async (path: string) => {
    const response = await fetch(path)
    if (!response.ok) throw new Error('The story files could not be loaded.')
    return response.json()
  }
  const [story, spy] = await Promise.all([
    get('/content/episode-bears-cave-01-bear-hunt.json'),
    get('/content/ispy-rounds.json'),
  ])
  return { episode: episodeSchema.parse(story), rounds: spySchema.parse(spy).rounds }
}
