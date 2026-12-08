import { emoji, forChild, type Episode } from './content'
import questContent from '../public/content/quests.json'
import type { Attempt } from './mastery'

export const DAY = 86400000
export const dayKey = (now = new Date()) => [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
export const reviewIntervals = [1,3,7]
export const quests = questContent.quests
export const dailyQuest = (date = new Date()) => quests[(date.getDay()+6)%7]
export function bookPages(episode:Episode,name:string) {
  const text = forChild(episode.storybook,name)
  const book = episode.id === 'bears-cave-01'
    ? text.replace('The bear had an [egg] and a [bun].','The bear had an [egg]. He had a [bun], too.')
    : text
  return book.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map(page => page.trim()).filter(Boolean) ?? [book]
}
export const bedtimePrompts = [
  'Who did Robin meet in the grass?',
  'Why was it dark in the cave?',
  'Tell me about this picture.',
  'Have you ever been somewhere dark, and what did you do?',
  'The bear gave her a big…',
]
export const coachingPhrases = [
  ['You kept trying!', 'Clever girl!'],
  ['Let’s sound it out together.', 'No, that’s wrong.'],
  ['I wonder what happens next…', 'What letter is this? (when she’s tired)'],
]
export function reviewQueue(attempts:Attempt[], now = Date.now()) {
  const words = new Map<string,Attempt[]>()
  for (const attempt of attempts) {
    if (!['Blending','Spelling','Spaced review'].includes(attempt.skill) || !emoji[attempt.item]) continue
    words.set(attempt.item,[...(words.get(attempt.item) ?? []),attempt])
  }
  return [...words].flatMap(([word, entries]) => {
    entries.sort((a,b) => a.timestamp-b.timestamp)
    let due = Infinity
    let streak = 0
    for (const attempt of entries) {
      if (attempt.skill !== 'Spaced review') {
        if (due === Infinity && attempt.correct) due = attempt.timestamp + DAY
        continue
      }
      if (!attempt.correct || !attempt.firstTry) streak = 0
      else if (attempt.timestamp >= due) streak = Math.min(streak+1,reviewIntervals.length-1)
      else continue
      due = attempt.timestamp + reviewIntervals[streak] * DAY
    }
    return due <= now ? [{word,due}] : []
  }).sort((a,b) => a.due-b.due)
}

export const oralRounds = [
  {kind:'Robot talk', instruction:'Listen to Hoot’s robot sounds, then tap the matching picture.', sounds:['d','o','g'], answer:'dog', choices:['dog','cat','pig']},
  {kind:'Rhyme time', instruction:'What rhymes with cat?', sounds:[], answer:'hat', choices:['bun','hat','sun']},
  {kind:'First sound I spy', instruction:'I spy something beginning with this sound.', sounds:['b'], answer:'bear', choices:['dog','bear','hen']},
  {kind:'Teach Hoot', instruction:'Hoot thinks these sounds say cat. Show him the picture they really say.', sounds:['p','i','g'], answer:'pig', choices:['pig','cat','cup']},
] as const

export const soundActions = [
  { sound:'s', emoji:'🐍', title:'Slinky snake', cue:'Curve your arm like a snake and make its hissing sound with me.' },
  { sound:'b', emoji:'🐻', title:'Stomping bear', cue:'Stomp like a bear and make one short sound with each step.' },
  { sound:'m', emoji:'😋', title:'Hungry Hoot', cue:'Rub your tummy like Hoot and hum with your lips closed.' },
  { sound:'t', emoji:'🐦', title:'Tapping bird', cue:'Tap your fingers like a little bird and make one short sound each time.' },
]
