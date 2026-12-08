const config = (app) => app.findRecordsByFilter("woods_config", "", "", 1, 0)[0]
const json = (record, field) => JSON.parse(record.getString(field))
const lookup = (app, collection, field, value) =>
  app.findRecordsByFilter(collection, field + " = {:value}", "", 1, 0, {value})[0]
const pinSet = (record) => !!record.getString("pinHash:hash")
const clipUrl = (record) => "/api/files/woods_clips/" + record.id + "/" + encodeURIComponent(record.getString("audio"))
const clips = (app, filter = "") => app.findRecordsByFilter("woods_clips", filter, "grapheme", 250, 0)
const stories = (app, filter = "") => app.findRecordsByFilter("woods_episodes", filter, "created", 200, 0)
const status = (e, code, message) => e.json(code, {message})
const header = (e, name) => e.request.header.get(name)
const parentSession = (e, app) => {
  const token = header(e, "X-Woods-Session")
  if (!/^[a-zA-Z0-9]{48}$/.test(token)) return null
  const record = lookup(app, "woods_sessions", "token", $security.sha256(token))
  return record && record.getInt("expires") > Date.now() ? record : null
}
function issueSession(app) {
  for (const record of app.findRecordsByFilter("woods_sessions", "expires <= {:now}", "", 0, 0, {now:Date.now()})) app.delete(record)
  const token = $security.randomString(48)
  const record = new Record(app.findCollectionByNameOrId("woods_sessions"))
  record.set("token", $security.sha256(token))
  record.set("expires", Date.now() + 20 * 60000)
  app.save(record)
  return token
}
function setPin(record, pin) {
  const recoveryCode = $security.randomString(24)
  record.set("pinHash", pin)
  record.set("recoveryHash", $security.sha256(recoveryCode))
  return recoveryCode
}
function eventList(app, kidsOnly) {
  const filter = kidsOnly
    ? "(payload.kind = 'sticker' || payload.kind = 'checkpoint' || payload.kind = 'complete' || payload.kind = 'picture' || payload.kind = 'elapsed' || payload.kind = 'quest' || payload.kind = 'note' || payload.kind = 'story-choice')"
    : ""
  return app.findRecordsByFilter("woods_events", filter, "created", 0, 0).map(record => json(record, "payload"))
}
function validEvent(event) {
  if (!event || typeof event !== "object" || !/^[a-zA-Z0-9-]{16,64}$/.test(event.id || "")) return false
  const short = (value, length) => typeof value === "string" && value.length > 0 && value.length <= length
  const number = (value, min, max) => Number.isFinite(value) && value >= min && value <= max
  const episode = () => short(event.episode, 60)
  if (event.kind === "attempt") {
    const a = event.attempt || {}
    return ["Letter sounds","Blending","Spelling","Finding","Reading aloud","Reading for meaning","Tricky words","Oral blending","Rhyme","First sound","Alien decoding","Spaced review"].includes(a.skill)
      && short(a.item, 100) && short(a.episodeId, 60)
      && typeof a.correct === "boolean" && typeof a.firstTry === "boolean"
      && number(a.hintsUsed, 0, 100) && number(a.responseMs, 0, 3600000)
      && number(a.timestamp, 1, Date.now() + 600000) && number(a.sceneIndex, 0, 100)
      && Array.isArray(a.graphemes) && a.graphemes.length <= 24 && a.graphemes.every(value => short(value, 24))
  }
  if (event.kind === "sticker") return short(event.emoji, 30) && short(event.word, 100) && episode()
  if (event.kind === "complete") return episode()
  if (event.kind === "checkpoint") return episode() && Number.isInteger(event.step) && number(event.step, 0, 20)
  if (event.kind === "elapsed") return number(event.ms, 1, 3600000)
  if (event.kind === "quest") return /^\d{4}-\d{2}-\d{2}$/.test(event.day) && short(event.label,180)
  if (event.kind === "story-choice") return episode() && short(event.prompt,40) && short(event.value,40)
  if (event.kind === "note") return Array.isArray(event.strokes) && event.strokes.length > 0 && event.strokes.length <= 30
    && event.strokes.every(stroke => Array.isArray(stroke) && stroke.length <= 250
      && stroke.every(point => Array.isArray(point) && point.length === 2 && point.every(value => number(value,0,100))))
  if (event.kind === "picture") return Array.isArray(event.items) && event.items.length > 0 && event.items.length <= 40
    && event.items.every(item => item && short(item.emoji, 30) && short(item.word, 100)
      && number(item.x, 0, 100) && number(item.y, 0, 100) && number(item.size, 36, 160))
  return false
}
module.exports = {
  bootstrap(e) {
    const record = config(e.app)
    const saved = eventList(e.app, false).filter(event => event.kind === "attempt").map(event => event.attempt)
    const {reviewQueue,mastery} = require(__hooks + "/episode-schema.cjs")
    const wordAttempts = saved.filter(a => ["Blending","Spelling","Spaced review"].includes(a.skill))
    const words = [...new Set(wordAttempts.map(a => a.item))]
    const sounds = {}
    for (const a of wordAttempts) if (a.correct && a.firstTry) {
      for (const grapheme of new Set(a.graphemes)) sounds[grapheme] = (sounds[grapheme] || 0) + 1
    }
    const learning = {sounds,due:reviewQueue(wordAttempts).map(a => a.word),
      mastered:words.filter(word => mastery(wordAttempts.filter(a => a.item === word)) === "Mastered")}
    return e.json(200, {learning,generation:record.getString("generation"), settings:json(record,"settings"),
      events:eventList(e.app, true), episodes:stories(e.app, "approved = true").map(item => json(item,"body")),
      clips:Object.fromEntries(clips(e.app, "approved = true").map(item => [item.getString("grapheme"),clipUrl(item)]))})
  },
  pinStatus(e) { return e.json(200, {configured:pinSet(config(e.app))}) },
  pin(e) {
    const { mode, pin, confirmation, previous } = e.requestInfo().body
    if (typeof pin !== "string" || !/^\d{4}$/.test(pin)) return status(e,400,"Enter four digits.")
    let outcome
    e.app.runInTransaction(app => {
      const record = config(app)
      if (mode === "setup") {
        if (pinSet(record)) { outcome = [409, {message:"A PIN is already set."}]; return }
        if (pin !== confirmation) { outcome = [400,{message:"The two PINs must match."}]; return }
        const recoveryCode = setPin(record, pin)
        app.save(record)
        outcome = [200,{token:issueSession(app),recoveryCode}]
        return
      }
      if (!["enter","change"].includes(mode) || !pinSet(record)) { outcome = [400,{message:"Set up a PIN first."}]; return }
      if (mode === "change" && !parentSession(e,app)) { outcome = [401,{message:"Unlock Grown-ups again."}]; return }
      if (record.getInt("blockedUntil") > Date.now()) { outcome = [429,{message:"Try again in one minute."}]; return }
      const supplied = mode === "change" ? previous : pin
      if (typeof supplied !== "string" || !/^\d{4}$/.test(supplied) || !record.getRaw("pinHash").validate(supplied)) {
        const failures = record.getInt("failures") + 1
        record.set("failures", failures >= 5 ? 0 : failures)
        if (failures >= 5) record.set("blockedUntil",Date.now() + 60000)
        app.save(record)
        outcome = [failures >= 5 ? 429 : 401, {message:failures >= 5 ? "Try again in one minute." : "That PIN didn’t match."}]
        return
      }
      record.set("failures",0)
      record.set("blockedUntil",0)
      let recoveryCode
      if (mode === "change") {
        if (pin !== confirmation) { outcome = [400,{message:"The two PINs must match."}]; return }
        recoveryCode = setPin(record, pin)
        for (const session of app.findRecordsByFilter("woods_sessions","","",0,0)) app.delete(session)
      }
      app.save(record)
      outcome = [200,{token:issueSession(app),recoveryCode}]
    })
    return e.json(outcome[0], outcome[1])
  },
  reset(e) {
    const { confirmation, recoveryCode } = e.requestInfo().body
    if (confirmation !== "RESET") return status(e,400,"Type RESET to confirm.")
    let success = false
    e.app.runInTransaction(app => {
      const record = config(app)
      const verified = typeof recoveryCode === "string" && /^[a-zA-Z0-9]{24}$/.test(recoveryCode)
        && $security.equal(record.getString("recoveryHash"),$security.sha256(recoveryCode))
      if (!parentSession(e, app) && !verified) return
      for (const name of ["woods_events","woods_sessions","woods_clips","woods_episodes"]) {
        for (const item of app.findRecordsByFilter(name,"","",0,0)) app.delete(item)
      }
      record.set("pinHash","")
      record.set("recoveryHash","")
      record.set("generation",$security.randomString(24))
      record.set("settings",{ childName:"Robin", limit:10, sound:true })
      record.set("failures",0)
      record.set("blockedUntil",0)
      app.save(record)
      success = true
    })
    return success ? e.json(200,{ok:true}) : status(e,401,"The recovery code didn’t match.")
  },
  events(e) {
    const { generation, events } = e.requestInfo().body
    if (!Array.isArray(events) || events.length > 50 || !events.every(validEvent)) return status(e,400,"Invalid progress data.")
    let accepted = false
    e.app.runInTransaction(app => {
      if (config(app).getString("generation") !== generation) return
      for (const payload of events) {
        if (lookup(app,"woods_events","eventId",payload.id)) continue
        const record = new Record(app.findCollectionByNameOrId("woods_events"))
        record.set("eventId",payload.id)
        record.set("payload",payload)
        app.save(record)
      }
      accepted = true
    })
    return accepted ? e.json(200,{ok:true}) : status(e,409,"The household was reset.")
  },
  parent(e) {
    if (!parentSession(e,e.app)) return status(e,401,"Unlock Grown-ups again.")
    return e.json(200,{settings:json(config(e.app),"settings"),events:eventList(e.app,false),
      clips:clips(e.app).map(item => ({key:item.getString("grapheme"),approved:item.getBool("approved"),url:clipUrl(item)})),
      episodes:stories(e.app).map(item => ({episode:json(item,"body"),approved:item.getBool("approved")}))})
  },
  settings(e) {
    if (!parentSession(e,e.app)) return status(e,401,"Unlock Grown-ups again.")
    const { childName, limit, sound, together, pet, relative, food } = e.requestInfo().body
    if (typeof childName !== "string" || !childName.trim() || childName.length > 40
      || !Number.isInteger(limit) || limit < 1 || limit > 60 || typeof sound !== "boolean") {
      return status(e,400,"Check the name and session length.")
    }
    const record = config(e.app)
    const extra = {}
    for (const [key,value] of Object.entries({pet,relative,food})) {
      if (value !== undefined && (typeof value !== "string" || value.length > 40)) return status(e,400,"Keep story details under 40 characters.")
      extra[key] = (value || "").trim()
    }
    record.set("settings",{childName:childName.trim(),limit,sound,together:together === true,...extra})
    e.app.save(record)
    return e.json(200,{ok:true})
  },
  clip(e) {
    if (!parentSession(e,e.app)) return status(e,401,"Unlock Grown-ups again.")
    const key = e.request.pathValue("key")
    if (!/^(?:(?:word:)?[a-z]{1,24}|(?:line|owly):[a-f0-9]{8})$/.test(key)) return status(e,400,"Invalid sound name.")
    const current = lookup(e.app,"woods_clips","grapheme",key)
    const { action } = e.requestInfo().body
    if (action === "delete" && current) e.app.delete(current)
    else if (action === "approve" && current) {
      current.set("approved",true)
      e.app.save(current)
    } else if (action === "upload") {
      const file = e.findUploadedFiles("audio")[0]
      if (!file) return status(e,400,"Choose an audio file first.")
      const record = current || new Record(e.app.findCollectionByNameOrId("woods_clips"))
      record.set("grapheme",key)
      record.set("approved",false)
      record.set("audio",file)
      e.app.save(record)
    } else return status(e,400,"Choose a recording action.")
    return e.json(200,{ok:true})
  },
  episode(e) {
    if (!parentSession(e,e.app)) return status(e,401,"Unlock Grown-ups again.")
    const { action, id, episode } = e.requestInfo().body
    if (typeof id !== "string" || !/^[a-z0-9-]{1,60}$/.test(id) || id === "bears-cave-01") return status(e,400,"Use a new episode ID.")
    const current = lookup(e.app,"woods_episodes","episodeId",id)
    if (action === "draft") {
      const { episodeSchema } = require(__hooks + "/episode-schema.cjs")
      const parsed = episodeSchema.safeParse(episode)
      if (!parsed.success || parsed.data.id !== id) return status(e,400,"The episode does not match the story schema.")
      const record = current || new Record(e.app.findCollectionByNameOrId("woods_episodes"))
      record.set("episodeId",id)
      record.set("body",parsed.data)
      record.set("approved",false)
      e.app.save(record)
    } else if (action === "delete" && current) e.app.delete(current)
    else if ((action === "approve" || action === "unpublish") && current) {
      current.set("approved",action === "approve")
      e.app.save(current)
    } else return status(e,400,"Choose an episode action.")
    return e.json(200,{ok:true})
  },
  logout(e) {
    const record = parentSession(e,e.app)
    if (record) e.app.delete(record)
    return e.json(200,{ok:true})
  },
}
