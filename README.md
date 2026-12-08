# Wordle Woods

A story-led phonics web app for phone and tablet. This release includes the complete *Robin’s bear hunt* episode, replayable I spy, Owly’s oral and movement games, alien decoding, a word tree, a sticker studio and a PIN-protected grown-ups dashboard. Additional episodes can be imported, reviewed and published as JSON.

## Install on a Proxmox LXC

Use a Debian or Ubuntu LXC with systemd, on x86-64 or ARM64. Copy the release archive onto the LXC and unpack it. The archive contains a production build, so the server needs neither Node.js nor a build tool.

```sh
apt-get update
apt-get install -y curl unzip ca-certificates
tar -xzf wordle-woods-home-server.tar.gz
cd wordle-woods
bash deploy/install.sh
```

The installer downloads and verifies PocketBase 0.36.0, starts the service on port 8090 and keeps the database and audio in `/var/lib/wordle-woods`. Set `WOODS_PORT` on the installer command to choose another port. Logs are available via `journalctl -u wordle-woods`. For backups, stop the service, copy the entire data directory, then restart the service. Keep the backup private.

### Nginx Proxy Manager and tablet setup

1. Create a Proxy Host with the hostname you use on your home network. Forward to the LXC’s LAN address over HTTP on 8090, at the root of that hostname.
2. Configure HTTPS with a certificate trusted by the tablet and turn on Force SSL. Keep the hostname on your local network or VPN, and limit direct access to port 8090 to the reverse proxy. If you use Nginx Proxy Manager’s Advanced field, you can set `client_max_body_size 8m;` and add `location ^~ /_/ { return 404; }` to hide PocketBase’s admin page.
3. Open the HTTPS URL. On iPad, use Safari’s **Add to Home Screen**. On Android, choose **Install app** in Chrome. HTTPS also enables microphone access and offline caching.
4. Press and hold the padlock for one second. Set a PIN and store the recovery code. In **Sounds**, record or upload pure letter sounds, then approve them. Add your own whole words and story lines if you want a familiar voice. A clip can be trimmed before saving and approval.

The included story speaks in two fixed British English voices. The narrator reads the story and Owly gives hints and plays the sound games. Both sets of clips are generated in advance and served by your own app. To use human voices, open **Grown-ups → Sounds → Narrator lines** or **Owly lines**, record or upload a take, then approve it. For an imported episode, record its lines here to give it narration. Pure phonics sounds always come from approved recordings. If a sound is missing in an oral activity, the grown-up can say it. Browser and device data are stored locally and synced when the home server is reachable. Open the app once over HTTPS before going offline. Grown-up controls require the server.

### Parent features

Turn on **Playing together** in Settings for optional story and bedtime cues. Grown-ups → Together has the before-play prompt, daily quest, printable troll note and mini-book. **We did it!** records a home-practice day. The dashboard shows first-try results on days with and without a quest. The optional example in `deploy/home-assistant.yaml` creates one daily notification from the public quest text. It reads no household progress.

In the bear hunt, tap the girl to move between scenes. Read the highlighted word at the cave, then drag the dog to the entrance or tap him to send him inside. After spelling “lit”, tap the lantern to light it. The story also has picture-led questions, route and companion choices, and a surprise studio background. Due words return at the start of later sessions after 1, 3 and 7 days. The word tree grows from spaced mastery. Other map areas await approved stories. Once an area has a story, the preceding bear hunt and evidence for its introductory sound open it.

### Development

Use Node.js 22.12 or later. Run `npm ci`, `npm test` and `npm run build`. To serve the build with PocketBase, run the following from the project folder with a local PocketBase 0.36.0 binary.

```sh
pocketbase serve --http=127.0.0.1:8090 --dir=./pb_data \
  --hooksDir=./pb_hooks --migrationsDir=./pb_migrations --publicDir=./dist
```

Run `npm run dev` in another terminal for Vite hot reload. The production build adds and precaches the service worker. The server integration test in `tests/server.mjs` resets its database, so use a disposable server and set `WOODS_TEST_URL` and `WOODS_SAMPLE_WAV` to point to it and a sample WAV file. See `deploy/PHONICS_AND_CONTENT.md` for writing and recording guidance.

## Credits

Fredoka and Andika are self-hosted under the SIL Open Font License. The supplied episode, I spy rounds and reference designs informed the app. The bundled narration was generated offline with the Apache-2.0 Kokoro v1.0 model using Emma for the narrator and George for Owly. See `deploy/licenses/` for the fonts and model card.

To regenerate spoken lines locally, install `kokoro-onnx` and FFmpeg, download the Kokoro v1.0 ONNX model and its voices bundle, then run `python3 deploy/render-voices.py --model /path/model.onnx --voices /path/voices.bin` after `npm ci`. Generated audio is bundled by `npm run build`.
