# Play Online (Windows host, friends anywhere)

Friends outside the home network join with a normal browser link. They
install nothing and create no account. The host PC runs the game as usual,
plus a free Cloudflare "quick tunnel" that gives it a public
`https://<random-words>.trycloudflare.com` address.

## How it fits together

```
friend's browser ──https──> Cloudflare ──tunnel──> gateway :3000 ─┬─ /gs/... -> game server :8090
home browsers ────http────────────────────────────> (cmd/gateway) └─ else    -> web UI :3001
```

- `cmd/gateway` puts the web UI and the game server behind one address.
  Requests under `/gs` go to the game server (with `/gs` removed); everything
  else goes to the web UI. Websockets pass through both.
- The game server runs with `SERVER_URL=/gs`, a path instead of a full
  address. Browsers then call the game server on whatever address they
  opened (home IP or tunnel link), so nothing has to change when the
  tunnel's random address changes. `ui/utils/socketUrl.ts` builds the
  websocket URL for both forms.
- Only the gateway listens on the network. The game server and web UI bind
  to `127.0.0.1`.

## Windows host setup

The Windows launcher lives in `scripts/windows/`:

- `Start Catan.cmd`: copy it next to the `tools\` and `sakura\` folders
  (for example `D:\Catan`). It runs `git pull --ff-only` on `sakura\`, then
  `scripts\windows\start-catan.ps1`, which reinstalls UI packages when
  `ui/package-lock.json` changed, builds the server and gateway, and starts
  MongoDB, the game server, the web UI and the gateway.
- `Play Online.cmd`: same, plus the online link. The first time, it asks
  before downloading `cloudflared.exe` (from Cloudflare's GitHub releases)
  into `tools\cloudflared\`. The link is printed, copied to the clipboard,
  and stays up until you press Enter in that window.

Expected folder layout: `tools\node\node-*-win-x64\`,
`tools\mongodb\mongodb-win32-*\bin\mongod.exe`, `tools\go\go\bin\go.exe`,
`tools\git\cmd\git.exe`.

## Playing

1. Host double-clicks `Play Online.cmd` and creates a room.
2. Host sends the room's address with the online link in front, for example
   `https://<random-words>.trycloudflare.com/abcd`.
3. Friends open it, pick a name and join.

The link changes on every start. Anyone with the link can open the game,
so share it only with the people you play with.

## Limits

- Quick tunnels are meant for testing: no uptime guarantee, and a limit on
  requests in flight that a handful of players stays well under.
- The web UI runs in development mode, so the first page load over the
  tunnel takes a few seconds while pages compile.
