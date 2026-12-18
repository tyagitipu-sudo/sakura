# Table Mode on a Raspberry Pi (no PC)

Table mode (`/table`, rules in `GAME_RULES_SPEC.md`, "Table Mode") can run on a Raspberry Pi connected to the projector, with no PC, server or internet during play. It uses a single offline HTML file, `table-standalone/catan-table.html`, that holds the whole page: code, tile images, sounds and styles.

## What you need

- Raspberry Pi 4 (or newer) with Raspberry Pi OS **with desktop** (Bookworm or Trixie).
- Chromium (preinstalled on Raspberry Pi OS; otherwise `sudo apt install chromium`).
- The projector on the Pi's HDMI port, plus a keyboard and/or mouse (a wireless one works best at the table).

## Install

On the Pi, open a terminal and run:

```bash
curl -fsSLO https://raw.githubusercontent.com/tyagitipu-sudo/sakura/master/scripts/pi/install-table-kiosk.sh
bash install-table-kiosk.sh
```

The installer:

1. Downloads `catan-table.html` into `~/catan-table/` (or copies a file you pass, for example from a USB stick: `bash install-table-kiosk.sh /media/$USER/USB/catan-table.html`).
2. Writes `~/catan-table/start.sh`, which opens the board in Chromium kiosk mode (full screen, no browser bars).
3. Adds a "Catan Table" desktop shortcut.
4. Starts the board automatically at login (labwc on current Raspberry Pi OS; Wayfire and the older X11 desktop are also handled).
5. Turns off screen blanking with `raspi-config` so the projector does not go dark mid-game (asks for your password).

Options: `--no-autostart` (shortcut only), `--uninstall` (remove the autostart entry). Re-run the installer to update the board file.

## Playing

- Alt+F4 closes the kiosk window. The game state is kept in Chromium's storage for that file, so closing or rebooting resumes the same game.
- All table mode keys work: Space rolls, type a total + Enter for real dice, P pieces, R robber, L log, `[` `]` resize, O rotate, F full screen.
- The controls hide after 3 seconds without mouse movement, so the projector shows only the board.

## Updating the offline file (developers)

After changing table mode, rebuild and commit the file:

```bash
cd ui
npm run table:standalone   # writes ../table-standalone/catan-table.html
```

The build (`ui/scripts/build-table-standalone.js`) bundles `ui/src/table/standalone.tsx` with esbuild and inlines the images, sounds and a Tailwind build limited to `ui/components/table/`.
