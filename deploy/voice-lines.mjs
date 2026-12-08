import ts from 'typescript-parser'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('../',import.meta.url)
const read = path => readFile(new URL(path,root),'utf8')
const parse = async path => JSON.parse(await read(path))
const unmark = text => text.replace(/\[([a-z]+)\]/gi,'$1')
const narrator = new Set()
const owly = new Set()
const sets = {narrator,owly}
const words = new Set('in lit sun bug dog bat cat hat egg bun hug not sad pig hen bear cap cup bed pen bus mug tree fox'.split(' '))
const episode = await parse('public/content/episode-bears-cave-01-bear-hunt.json')
const spy = await parse('public/content/ispy-rounds.json')
for (const scene of [...episode.scenes,...spy.rounds]) {
  narrator.add(unmark(scene.narration))
  narrator.add(scene.after)
  if (scene.dialogue) owly.add(scene.dialogue)
  if (scene.interaction) owly.add(scene.interaction.prompt)
  const task = scene.task
  if (task.t === 'go') owly.add(task.label)
  else words.add(task.w)
  if (task.t === 'spell') owly.add(`Spell ${task.w}.`)
  if (task.t === 'seek') {
    owly.add(`Find the ${task.find}!`)
    owly.add(task.q + ' Spell the answer.')
  }
  for (const match of scene.narration.matchAll(/\[([a-z]+)\]/gi)) owly.add(`That word is ${match[1]}.`)
}
for (const page of episode.storybook.match(/[^.!?]+[.!?]+|[^.!?]+$/g)) {
  narrator.add(unmark(page.trim()))
}
for (const word of words) {
  owly.add(`That’s ${word}!`)
}
for (const word of ['zop','zot','pop','tib','tip','bib']) owly.add(`My name is ${word}.`)
for (const face of ['laughing face','silly face','cheeky face','party face','cool face','ghost','clown','surprised face','rainbow','unicorn']) {
  owly.add(`That’s ${face}!`)
}
for (const town of ['The bear’s cave','The troll under the bridge','The dragon on the hill','The fox in the den','The monkey in the tree']) {
  owly.add(town+'.')
  owly.add(town+'. Coming soon.')
}
for (const text of [
  'Tap the shining word.', 'Tap each stone. A grown-up can help with the sounds.', 'Tap the stones to hear the sounds.',
  'That’s a sticker from your adventure.', 'Which picture matches the sounds?', 'On we go!', 'I heard you practised your sounds at home today!',
  'Owly heard you practised your sounds at home today!', 'Listen again, then tap a picture.',
]) owly.add(text)
narrator.add('Grown-up, how did the reading go?')
for (const path of ['game','practice','learning','world','studio','audio']) {
  const filename = fileURLToPath(new URL(`src/${path}.${['learning','audio'].includes(path) ? 'ts' : 'tsx'}`,root))
  const source = ts.createSourceFile(filename,await readFile(filename,'utf8'),ts.ScriptTarget.ESNext,true)
  const literal = node => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
  const collect = (node, set) => {
    if (literal(node)) set.add(node.text)
    if (ts.isConditionalExpression(node)) {
      collect(node.whenTrue,set)
      collect(node.whenFalse,set)
    }
  }
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const name = node.expression.text
      const speaker = name === 'utter' ? sets.narrator : name === 'owly' ? sets.owly : null
      if (speaker) for (const arg of node.arguments) collect(arg,speaker)
    }
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) &&
      ['instruction','cue','reply','title'].includes(node.name.text)) collect(node.initializer,owly)
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      if (node.name.text === 'owlySample' && node.initializer) collect(node.initializer,owly)
      if (node.name.text === 'narratorSample' && node.initializer) collect(node.initializer,narrator)
    }
    if (ts.isJsxAttribute(node) && node.name.getText(source) === 'instruction' && node.initializer) collect(node.initializer,owly)
    ts.forEachChild(node,visit)
  }
  visit(source)
}
process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(sets).map(([role,values]) =>
  [role,[...values].filter(text => text.trim()).sort()]))))
