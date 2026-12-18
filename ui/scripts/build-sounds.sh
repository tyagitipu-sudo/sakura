#!/usr/bin/env bash
# Builds the game's sound effects from the earshot sound catalogue by Leon Lin
# (MIT), as packed in the @storytype/sounds-earshot npm package. Every sound
# picked here is rendered from public-domain (CC0 1.0) recordings, mostly from
# BigSoundBank; the /credits page lists them.
# Output: ui/assets/runtime/shared/sound/*.mp3
#
# Usage (from ui/): npm install --no-save @storytype/sounds-earshot && bash scripts/build-sounds.sh
# Needs ffmpeg and awk.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="${EARSHOT_DIR:-node_modules/@storytype/sounds-earshot/files}"
OUT="assets/runtime/shared/sound"
[ -d "$SRC" ] || { echo "missing $SRC (npm install --no-save @storytype/sounds-earshot)"; exit 1; }
mkdir -p "$OUT"

# enc <source.mp3> <name> [max seconds] [gain dB]
# earshot already levels every sound at -21 LUFS with peaks under -1 dBFS, so
# this only trims long sources (with a short fade) and sets a per-sound gain.
# No compression or loudness processing, which made the old set sound harsh.
enc() {
  local len="${3:-0}" gain="${4:-0}" trim="anull"
  if [ "$len" != "0" ]; then
    trim="atrim=0:$len,afade=t=out:st=$(awk "BEGIN{print $len - 0.25}"):d=0.25"
  fi
  ffmpeg -v error -y -i "$SRC/$1" \
    -af "$trim,volume=${gain}dB,aresample=44100" \
    -ac 1 -b:a 128k "$OUT/$2.mp3"
}

enc dice-throw.mp3        dice     0    -1.5   # two dice thrown on a wooden table
enc notify-knock.mp3      turn     0    0    # your turn: two light knocks on wood
enc like-pop.mp3          chat     0   -4    # chat message: a small soft pop
enc flick-paper.mp3       playcard 0.7  0    # development card played
enc page-turn.mp3         buycard  0.8 -2    # development card bought
enc coin-cup.mp3          trade    0    +2    # trade completed: a coin into a cup
enc pop-mouth.mp3         offer    0   -3    # new trade offer
enc book-place.mp3        build    0   -1    # piece set down on the table
enc sword-draw.mp3        robber   1.2 +5    # robber moved / knight
enc applause-audience.mp3 gameover 2.6 +3    # game ended
enc crowd-cheer.mp3       win      3.2  0    # you won
echo "sounds built in $OUT"
