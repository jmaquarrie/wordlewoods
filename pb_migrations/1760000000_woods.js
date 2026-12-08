migrate((app) => {
  const config = new Collection({ type: "base", name: "woods_config", fields: [
    {name:"settings", type:"json"}, {name:"pinHash", type:"password", hidden:true},
    {name:"recoveryHash", type:"text"}, {name:"generation", type:"text", required:true},
    {name:"failures", type:"number"}, {name:"blockedUntil", type:"number"},
  ] })
  const events = new Collection({ type: "base", name: "woods_events", fields: [
    {name:"created", type:"autodate", onCreate:true},
    {name:"eventId", type:"text", required:true}, {name:"payload", type:"json", required:true},
  ], indexes:["CREATE UNIQUE INDEX idx_woods_event_id ON woods_events (eventId)"] })
  const clips = new Collection({ type: "base", name: "woods_clips", fields: [
    {name:"grapheme", type:"text", required:true}, {name:"approved", type:"bool"},
    {name:"audio", type:"file", required:true, maxSize:5242880, maxSelect:1,
      mimeTypes:["audio/webm","audio/ogg","audio/mpeg","audio/mp4","audio/wav","audio/x-wav","audio/aac","audio/flac","video/webm"]},
  ], indexes:["CREATE UNIQUE INDEX idx_woods_grapheme ON woods_clips (grapheme)"] })
  const episodes = new Collection({ type: "base", name: "woods_episodes", fields: [
    {name:"created", type:"autodate", onCreate:true},
    {name:"episodeId", type:"text", required:true}, {name:"body", type:"json", required:true}, {name:"approved", type:"bool"},
  ], indexes:["CREATE UNIQUE INDEX idx_woods_episode_id ON woods_episodes (episodeId)"] })
  const sessions = new Collection({ type: "base", name: "woods_sessions", fields: [
    {name:"token", type:"text", required:true}, {name:"expires", type:"number", required:true},
  ], indexes:["CREATE UNIQUE INDEX idx_woods_session_token ON woods_sessions (token)"] })
  for (const collection of [config,events,clips,episodes,sessions]) app.save(collection)
  const record = new Record(config)
  record.set("settings", { childName:"Robin", limit:10, sound:true })
  record.set("generation", $security.randomString(24))
  app.save(record)
}, (app) => {
  for (const name of ["woods_sessions","woods_episodes","woods_clips","woods_events","woods_config"]) {
    app.delete(app.findCollectionByNameOrId(name))
  }
})
