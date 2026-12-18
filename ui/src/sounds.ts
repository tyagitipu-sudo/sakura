import { sound } from "@pixi/sound";

/**
 * Game sound effects. Built by scripts/build-sounds.sh from the earshot
 * catalogue by Leon Lin (MIT), rendered from CC0 recordings; see /credits.
 */
export enum SOUND {
    DICE = "soundDice",
    TURN = "soundRing",
    CHAT = "soundChat",
    PLAY_CARD = "soundPlayCard",
    BUY_CARD = "soundBuyCard",
    TRADE = "soundTrade",
    OFFER = "soundOffer",
    BUILD = "soundBuild",
    ROBBER = "soundRobber",
    GAME_OVER = "soundGameOver",
    WIN = "soundWin",
}

const FILES: Record<SOUND, string> = {
    [SOUND.DICE]: "dice.mp3",
    [SOUND.TURN]: "turn.mp3",
    [SOUND.CHAT]: "chat.mp3",
    [SOUND.PLAY_CARD]: "playcard.mp3",
    [SOUND.BUY_CARD]: "buycard.mp3",
    [SOUND.TRADE]: "trade.mp3",
    [SOUND.OFFER]: "offer.mp3",
    [SOUND.BUILD]: "build.mp3",
    [SOUND.ROBBER]: "robber.mp3",
    [SOUND.GAME_OVER]: "gameover.mp3",
    [SOUND.WIN]: "win.mp3",
};

const VOLUME: Partial<Record<SOUND, number>> = {
    [SOUND.BUILD]: 0.8,
    [SOUND.OFFER]: 0.8,
};

/** Register every sound with @pixi/sound (safe to call more than once). */
export function registerSounds() {
    for (const [name, file] of Object.entries(FILES)) {
        if (!sound.exists(name)) {
            sound.add(name, {
                url: `/assets/shared/sound/${file}`,
                preload: true,
                volume: VOLUME[name as SOUND] ?? 1,
            });
        }
    }
}

/** Play a sound if it is loaded; never throws. */
export function play(name: SOUND) {
    try {
        if (sound.exists(name)) {
            sound.play(name);
        }
    } catch (err) {
        console.warn("could not play sound", name, err);
    }
}
