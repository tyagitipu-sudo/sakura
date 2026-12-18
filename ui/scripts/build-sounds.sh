#!/usr/bin/env bash
# Builds the game's sound effects from SFX Kit by Wyzowl (CC0 1.0), as packed
# in the @fastmotion/sfx npm package. Output: ui/assets/runtime/shared/sound/*.mp3
#
# Usage (from ui/): npm install --no-save @fastmotion/sfx && bash scripts/build-sounds.sh
# Needs ffmpeg. Credits are listed on the /credits page.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="${SFX_DIR:-node_modules/@fastmotion/sfx/sounds}"
OUT="assets/runtime/shared/sound"
[ -d "$SRC" ] || { echo "missing $SRC (npm install --no-save @fastmotion/sfx)"; exit 1; }
mkdir -p "$OUT"

# Encode one source to mp3 with a gentle loudness match.
enc() { # enc <src.flac> <name> [extra filter]
  ffmpeg -v error -y -i "$SRC/$1" -af "${3:-anull},apad=pad_dur=0.1,loudnorm=I=-20:TP=-2,aresample=44100" \
    -ac 1 -b:a 96k "$OUT/$2.mp3"
}

# Dice: a short rattle of wooden and plastic taps settling on the table.
ffmpeg -v error -y \
  -i "$SRC/foley/foley-wood-touch.flac" -i "$SRC/foley/foley-plastic-touch.flac" \
  -i "$SRC/foley/foley-wood-touch.flac" -i "$SRC/foley/foley-plastic-touch.flac" \
  -i "$SRC/foley/foley-wood-touch.flac" -i "$SRC/impacts/impact-light-soft.flac" \
  -filter_complex "\
[0]adelay=0|0,volume=1.0[a];[1]adelay=60|60,volume=0.9[b];[2]adelay=130|130,volume=0.8[c];\
[3]adelay=210|210,volume=0.6[d];[4]adelay=300|300,volume=0.45[e];[5]adelay=420|420,volume=0.35[f];\
[a][b][c][d][e][f]amix=inputs=6:normalize=0,loudnorm=I=-18:TP=-2,aresample=44100" \
  -ac 1 -b:a 96k "$OUT/dice.mp3"

enc notifications/notification-attention-soft.flac turn        # your turn
enc notifications/notification-message-in-soft.flac chat      # chat message
enc foley/foley-card-slide.flac playcard                       # development card played
enc foley/foley-card-touch.flac buycard                        # development card bought
enc money/money-coin-stack.flac trade                          # trade completed
enc pops/pop-small-bubble.flac offer                           # new trade offer
enc impacts/impact-light-firm.flac build                       # piece placed
enc impacts/impact-deep-soft.flac robber "atrim=0:0.8,afade=t=out:st=0.5:d=0.3" # robber / 7
enc notifications/notification-success-warm.flac gameover      # game ended
ffmpeg -v error -y -i "$SRC/notifications/notification-success-fanfare.flac" \
  -i "$SRC/celebration/celebration-applause-small.flac" \
  -filter_complex "[1]adelay=350|350,volume=0.5[ap];[0][ap]amix=inputs=2:normalize=0,loudnorm=I=-18:TP=-2,aresample=44100" \
  -ac 1 -b:a 96k "$OUT/win.mp3"
echo "sounds built in $OUT"
