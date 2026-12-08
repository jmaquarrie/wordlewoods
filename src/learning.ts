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
  return text.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map(page => page.trim()).filter(Boolean) ?? [text]
}
export const bedtimePrompts = [
  'Who did you meet on the way to the picnic?',
  'How did you see inside the cave?',
  'Tell me about this picture.',
  'What would you pack for a picnic in the woods?',
  'What did the bear do before you went home?',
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
  {kind:'Robot talk', instruction:'I’ll say the sounds one at a time. Listen, then tap the picture.', sounds:['d','o','g'], answer:'dog', choices:['dog','cat','pig']},
  {kind:'Rhyme time', instruction:'What rhymes with cat?', sounds:[], answer:'hat', choices:['bun','hat','sun']},
  {kind:'First sound I spy', instruction:'I spy something beginning with this sound.', sounds:['b'], answer:'bear', choices:['dog','bear','hen']},
  {kind:'Teach Owly', instruction:'I think these sounds say cat. Can you show me which picture they really match?', sounds:['p','i','g'], answer:'pig', choices:['pig','cat','cup']},
] as const

export const soundActions = [
  { sound:'s', emoji:'🐍', title:'Slinky snake', cue:'Curve your arm like a snake and make its hissing sound with me.' },
  { sound:'b', emoji:'🐻', title:'Stomping bear', cue:'Stomp like a bear and make one short sound with each step.' },
  { sound:'m', emoji:'😋', title:'Hungry Owly', cue:'Rub your tummy like Owly and hum with your lips closed.' },
  { sound:'t', emoji:'🐦', title:'Tapping bird', cue:'Tap your fingers like a little bird and make one short sound each time.' },
]
