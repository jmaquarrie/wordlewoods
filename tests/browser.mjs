import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = process.env.WOODS_TEST_URL ?? 'http://127.0.0.1:3100'
const story = JSON.parse(await readFile('public/content/episode-bears-cave-01-bear-hunt.json','utf8'))
const browser = await chromium.launch({executablePath:process.env.WOODS_CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']})
try {
  const context = await browser.newContext({viewport:{width:1440,height:930}})
  await context.addInitScript(() => {
    window.Audio = class extends EventTarget {
      play() {
        setTimeout(() => this.dispatchEvent(new Event('ended')),8)
        return Promise.resolve()
      }
    }
  })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror',error => problems.push(error.message))
  page.setDefaultTimeout(5000)
  const button = name => page.getByRole('button',{name,exact:true})
  const heading = name => page.getByRole('heading',{name,exact:true})
  await page.goto(base)
  await heading('Explore the woods').waitFor()
  await page.getByRole('button',{name:/Robin's bear hunt/}).click()
  const interludes = new Map([[1,'Under the trees'],[2,'Pip'],[3,'A bat'],[6,'Happy'],[9,'A flower']])
  for (const [index,scene] of story.scenes.entries()) {
    await heading(scene.title).waitFor()
    assert.equal(await button('Next').count(),0)
    if (scene.task.t !== 'go' || scene.narration.includes('[')) {
      assert.equal(await button(scene.interaction.label).count(),0)
    }
    for (const match of scene.narration.matchAll(/\[([a-z]+)\]/gi)) {
      assert.equal(await page.getByLabel('Spelling tiles').count(),0)
      await button(match[1]).click()
    }
    const {task} = scene
    if (task.t === 'blend') {
      for (const [at,letter] of [...task.w].entries()) {
        const stones = page.getByLabel('Sound stones').getByRole('button')
        if (at+1 < task.w.length) assert.equal(await stones.nth(at+1).isDisabled(),true)
        await stones.nth(at).click()
      }
      if (index === 0) {
        await button('bus').click()
        assert.equal(await button('Next').count(),0)
      }
      await page.getByLabel('Picture choices').getByRole('button',{name:task.w,exact:true}).click()
    }
    if (task.t === 'seek') {
      await button('bone').click()
      await button(task.find).click()
    }
    if (task.t === 'spell' || task.t === 'seek') {
      const tiles = page.getByLabel('Spelling tiles')
      if (index === 2) {
        assert.equal(await button('Undo').count(),0)
        for (const letter of 'dat') await tiles.getByRole('button',{name:letter,exact:true}).click()
        const next = tiles.getByRole('button',{name:'d',exact:true})
        await next.waitFor()
        assert.equal(await tiles.getByRole('button',{name:'a',exact:true}).isDisabled(),true)
      }
      for (const letter of task.w) await tiles.getByRole('button',{name:letter,exact:true}).click()
    }
    const interaction = scene.interaction
    const actor = button(interaction.label)
    if (interaction.kind === 'drag') {
      await page.setViewportSize({width:390,height:844})
      await actor.waitFor()
      const dog = await actor.boundingBox()
      const cave = await button(interaction.target).boundingBox()
      assert.ok(dog && cave)
      const x = dog.x + dog.width/2
      const y = dog.y + dog.height/2
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(x,y-65,{steps:6})
      await page.mouse.up()
      await heading(scene.title).waitFor()
      assert.equal(await actor.isEnabled(),true)
      await actor.click({trial:true})
      const returned = await actor.boundingBox()
      assert.ok(returned)
      const startX = returned.x + returned.width/2
      const startY = returned.y + returned.height/2
      const touch = await context.newCDPSession(page)
      const endX = cave.x + cave.width/2
      const endY = cave.y + cave.height/2
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:startX,y:startY}]})
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:(startX+endX)/2,y:(startY+endY)/2}]})
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:endX,y:endY}]})
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await heading('What do you think is in the cave?').waitFor()
      await touch.detach()
      await page.setViewportSize({width:1440,height:930})
    } else if (interaction.kind === 'tap') {
      assert.equal(await page.locator('.scene-unlit').count(),1)
      await actor.click()
      assert.equal(await page.locator('.scene-unlit').count(),0)
    } else if (index === 1) {
      await actor.and(page.locator(":enabled")).waitFor()
      await actor.focus()
      await page.keyboard.press('Enter')
    } else await actor.click()
    if (interludes.has(index)) {
      await button(interludes.get(index)).click()
      await button('Next').click()
    }
  }
  await heading('My bedtime story').waitFor()
  assert.equal(await button('She read them').count(),0)
  const pages = story.storybook.match(/[^.!?]+[.!?]+|[^.!?]+$/g)
  for (const [index,line] of pages.entries()) {
    for (const found of line.matchAll(/\[([a-z]+)\]/gi)) await button(found[1]).click()
    if (index !== pages.length-1) await button('Next page').click()
  }
  await button('She read them').click()
  await heading('You finished the story!').waitFor()
  await button('Sticker studio').click()
  await button('Toggle twilight background').click()
  await button('Add unicorn').click()
  await button('Save picture').click()
  await button('Saved pictures').click()
  await button('Open saved picture').waitFor()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller))
  await page.waitForTimeout(350)
  await context.setOffline(true)
  await page.reload()
  await heading('Sticker studio').waitFor()
  await button('Saved pictures').click()
  await button('Open saved picture').waitFor()
  await context.setOffline(false)
  await page.goto(base)
  await heading('Explore the woods').waitFor()
  const lock = button('Grown-ups, press and hold')
  const bounds = await lock.boundingBox()
  await page.mouse.move(bounds.x + bounds.width/2,bounds.y + bounds.height/2)
  await page.mouse.down()
  await heading('Grown-ups').waitFor()
  await page.mouse.up()
  await page.getByLabel('PIN',{exact:true}).fill('3141')
  await page.getByLabel('Confirm PIN',{exact:true}).fill('3141')
  await button('Set PIN').click()
  await heading('Word history').waitFor()
  await button('Together').click()
  await button('We did it!').click()
  await button('Done today').waitFor()
  await button('Settings').click()
  await page.getByLabel('Playing together, with optional grown-up cues').check()
  await button('Save settings').click()
  await page.getByRole('status').filter({hasText:'Settings saved.'}).waitFor()
  await button('Lock grown-ups').click()
  await heading('Enter your PIN').waitFor()
  await page.setViewportSize({width:390,height:844})
  await page.goto(base)
  await heading('Explore the woods').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true)
  assert.deepEqual(problems,[])
  console.log('Desktop and phone layouts, character movement, touch drag, lantern, full story, strict gating, bedtime, studio, offline reload, long-press PIN and home quest passed.')
} finally {
  await browser.close()
}
