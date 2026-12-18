import * as PIXI from "pixi.js";
import * as assets from "./assets";
import * as trade from "./trade";
import * as canvas from "./canvas";
import * as buttons from "./buttons";
import * as windows from "./windows";
import * as anim from "./animation";
import * as state from "./state";
import * as board from "./board";
import { buildHUDLayout } from "./hud/layoutEngine";
import type { HUDLayoutResult } from "./hud/types";
import {
    computeDevConfirmationPosition,
    computeHandPosition,
    computeHandWidth,
} from "./hudLayout";
import * as tsg from "../tsg";
import { getCommandHub, getThisPlayerOrder, isSpectator } from "./ws";
import { CardType, DevelopmentCardType } from "./entities";
import { getBottomRailConfig, getHandConfig } from "./uiConfig";
import { createDockRail } from "./uiDock";

export let handWindow: HandWindow | undefined;

const cardTextures: { [t in CardType]: PIXI.Texture } = {} as any;
const currentCards: number[] = [];

/** Development card confirmation */
let devConfirmationWindow: PIXI.Container;
let devConfirmationSprite: PIXI.Sprite;
let devConfirmationYesNoWindow: windows.YesNoWindow;
let usingDevCardType: number;

let handWindowWidth = 750;

function getHandWindowHeight() {
    return getBottomRailConfig().handHeight;
}

function layoutDevConfirmationControls() {
    const selectedCard = assets.cards[usingDevCardType + 100];
    const handConfig = getHandConfig();
    if (
        !devConfirmationYesNoWindow?.container ||
        !devConfirmationSprite ||
        !selectedCard
    ) {
        return;
    }

    const previewHeight =
        (handConfig.devConfirmationCardWidth * selectedCard.height) /
        selectedCard.width;

    devConfirmationYesNoWindow.container.x =
        handConfig.devConfirmationCardWidth + handConfig.devConfirmationButtonGap;
    devConfirmationYesNoWindow.container.y = Math.max(
        0,
        Math.round(
            (previewHeight - handConfig.devConfirmationButtonHeight) / 2,
        ),
    );
}

export function relayout() {
    if (!canvas.app) {
        return;
    }

    const layout = buildHUDLayout({
        canvasWidth: canvas.getWidth(),
        canvasHeight: canvas.getHeight(),
    });
    const expectedHandWidth = layout.widgets.hand?.width ?? computeHandWidth(canvas.getWidth());
    if (
        handWindow &&
        !handWindow.container.destroyed &&
        handWindowWidth !== expectedHandWidth
    ) {
        const prevDevCards = [...handWindow.developmentCards];
        const prevDevUsable = [...handWindow.developmentCardsUsable];
        const prevInteractive = handWindow.interactive;
        const isVisible = handWindow.container.visible;
        handWindow.container.destroy({ children: true });
        handWindow = new HandWindow(
            canvas.app.stage,
            expectedHandWidth,
            getHandWindowHeight(),
        );
        handWindowWidth = expectedHandWidth;
        handWindow.clickCallback = cardClick;
        handWindow.allowWildcard = true;
        handWindow.showWildcardCount = false;
        handWindow.container.visible = isVisible;
        handWindow.setDevelopmentCards(prevDevCards);
        for (let i = 0; i < prevDevUsable.length; i++) {
            handWindow.setDevelopmentCardUsable(i, prevDevUsable[i]);
        }
        handWindow.interactive = prevInteractive;
        handWindow.setCards(JSON.parse(JSON.stringify(currentCards)));
    }

    if (handWindow && !handWindow.container.destroyed) {
        applyHUDLayout(layout);
    }

    if (devConfirmationWindow && !devConfirmationWindow.destroyed) {
        applyHUDLayout(layout);
        layoutDevConfirmationControls();
    }

    canvas.app.markDirty();
}

export function applyHUDLayout(layout: HUDLayoutResult) {
    const handFrame = layout.widgets.hand;
    const confirmationFrame = layout.widgets.devConfirmation;
    if (handWindow && !handWindow.container.destroyed && handFrame) {
        handWindow.container.x = handFrame.x;
        handWindow.container.y = handFrame.y;
    }
    if (
        devConfirmationWindow &&
        !devConfirmationWindow.destroyed &&
        confirmationFrame
    ) {
        devConfirmationWindow.x = confirmationFrame.x;
        devConfirmationWindow.y = confirmationFrame.y;
    }
}

/**
 * Draw a card texture to a sprite
 * @param t card type
 * @param sprite sprite to draw to
 * @param width width of the sprite
 * @param borderWidth border width of the sprite
 * @returns
 */
export function getCardTexture(
    t: CardType,
    sprite: PIXI.Sprite,
    width = 48,
    borderWidth = 12,
) {
    const simg = assets.cards[t];
    const scale = width / simg.width;

    const inner = new PIXI.Sprite();
    inner.zIndex = -1;
    sprite.addChild(inner);
    sprite.sortableChildren = true;

    // This is very hacky; the hand cards use a border of 12, so we
    // cache the texture when this parameter is used. Further, we cache
    // the the graphic as a texture with a lower resolution to improve
    // the anti-aliasing.
    const shouldCache = borderWidth === 12;

    if (shouldCache && cardTextures[t]?.valid) {
        inner.texture = cardTextures[t];
    } else {
        assets.assignTexture(inner, simg, () => {
            // Mask the card texture to remove corners
            const g = new PIXI.Graphics()
                .beginTextureFill({ texture: inner.texture })
                .drawRoundedRect(0, 0, simg.width, simg.height, simg.width / 12)
                .endFill();

            // Generate texture from masked graphic
            inner.texture = canvas.app.generateRenderTexture(g);

            // Cache texture if hand card
            if (shouldCache) {
                cardTextures[t] = inner.texture;
            }
        });
    }

    inner.scale.set(scale);
}

/** Class to display a hand of cards in a window */
/** Index in a trade's card array that holds "?" cards */
export const TRADE_WILDCARD_SLOT = 0;
/** Texture key in assets.cards for the "?" card */
export const TRADE_WILDCARD_TEXTURE = 300;

export class HandWindow {
    private _interactive: boolean = false;
    public readonly cards: number[] = new Array(9).fill(0);
    private readonly clickableCardTypes: boolean[] = new Array(9).fill(true);

    public readonly developmentCards: number[] = new Array(31).fill(0);
    public readonly developmentCardsUsable: boolean[] = new Array(31).fill(
        true,
    );

    public readonly container = new PIXI.Container();
    public readonly cardSprites: {
        [key: number]: (anim.TranslatableSprite & {
            ratioOverlay?: PIXI.Container;
        })[];
    } = {};

    private ratios: number[] = new Array(9).fill(0);
    private showingRatios: boolean = false;
    public noRatioStride = false;
    /** Render slot 0 of `cards` as "?" trade cards */
    public allowWildcard = false;
    /** Show the count badge on "?" cards (off in the player's own hand) */
    public showWildcardCount = true;
    public contentInsetLeft = 10;

    /** Callback when a card is clicked */
    public clickCallback?: (cardType: number) => void;

    /**
     * Width of each card in the hand.
     * Must be set before the hand is rendered.
     */
    public cardWidth = 48;

    private readonly X_DELTA = 8;
    private readonly MAX_SOFT = 2;
    private readonly SHELL_INSET_X = 2;
    private readonly SHELL_INSET_Y = 0;

    /**
     * Create a new hand window
     * @param parent Container to add to
     * @param width Width of the hand
     * @param height Height of the hand
     * @param hasCounts Add count sprites to each card
     * @param shouldAnimate Should the hand cards animate
     */
    constructor(
        private parent: PIXI.Container,
        private width: number,
        private height: number,
        private hasCounts: boolean = true,
        private shouldAnimate: boolean = true,
    ) {
        const shell = createDockRail({
            width: width - this.SHELL_INSET_X * 2,
            height: height - this.SHELL_INSET_Y * 2,
        });
        shell.x = this.SHELL_INSET_X;
        shell.y = this.SHELL_INSET_Y;
        this.container.addChild(shell);
        this.render();
        this.parent.addChild(this.container);
    }

    /**
     * Set which cards can be clicked
     * @param types quantities of each card type
     */
    public setClickableCardTypes(types?: number[]) {
        for (let i = 0; i < this.clickableCardTypes.length; i++) {
            const val = types ? types.includes(i) : true;
            this.clickableCardTypes[i] = val;
            const sprites = this.cardSprites[i];
            if (!sprites) {
                continue;
            }

            for (const s of sprites) {
                s.interactive = val;
                s.cursor = val ? "pointer" : "default";
                s.tint = val ? 0xffffff : 0x666666;
                s.children.forEach((c) =>
                    c instanceof PIXI.Sprite ? (c.tint = s.tint) : false,
                );
            }
        }
    }

    /**
     * Get total number of cards in hand
     */
    public cardCount() {
        let s = 0;
        for (const c of this.cards) {
            s += c;
        }
        return s;
    }

    /**
     * Get total number of development cards in hand
     */
    public devCardCount() {
        let s = 0;
        for (const c of this.developmentCards) {
            s += c;
        }
        return s;
    }

    /**
     * Render the hand window
     * @param skipAnimation if true, don't animate the cards
     */
    public render(skipAnimation: boolean = false) {
        canvas.app.markDirty();
        let dx = this.contentInsetLeft;

        const renderCardType = (ct: number, quantity: number) => {
            if (quantity < 0) return;

            if (!this.cardSprites[ct]) {
                this.cardSprites[ct] = [];
            }

            while (this.cardSprites[ct].length < quantity) {
                const cardSprite = new PIXI.Sprite();
                cardSprite.interactive = this._interactive;
                cardSprite.cursor = "pointer";
                cardSprite.visible = false;
                getCardTexture(
                    ct === TRADE_WILDCARD_SLOT ? TRADE_WILDCARD_TEXTURE : ct,
                    cardSprite,
                    this.cardWidth,
                );
                cardSprite.on("pointerdown", (event) => {
                    event?.stopPropagation();
                    if (this.clickableCardTypes[ct] || ct >= 100) {
                        this.clickCallback?.(ct);
                    }
                });
                this.cardSprites[ct].push(cardSprite);

                if (ct === TRADE_WILDCARD_SLOT) {
                    new windows.TooltipHandler(
                        cardSprite,
                        "? card: an open slot in a trade. Other players fill it in with a counter-offer.",
                    );
                }

                // Card count
                if (
                    this.hasCounts &&
                    ct < 100 &&
                    (ct !== TRADE_WILDCARD_SLOT || this.showWildcardCount)
                ) {
                    const btn = buttons.getCountSprite(19, 20, 13);
                    btn.sprite.anchor.x = 1;
                    btn.sprite.x = this.cardWidth;
                    btn.sprite.zIndex = 1;
                    btn.text.text = `${
                        this.cardSprites[ct].indexOf(cardSprite) + 1
                    }`;
                    cardSprite.addChild(btn.sprite);
                }

                // Dev card hover
                if (ct >= 100) {
                    cardSprite.interactive = true;
                    new windows.TooltipHandler(
                        cardSprite,
                        getDevCardText(ct - 100),
                    );
                }

                cardSprite.visible = false;
                this.container.addChild(cardSprite);
            }

            for (let i = quantity; i < this.cardSprites[ct].length; i++) {
                this.cardSprites[ct][i].visible = false;
                this.cardSprites[ct][i]
                    .listeners("mouseout")
                    .forEach((f) => f(null as any));
            }

            if (quantity == 0) {
                return;
            }

            for (let i = 0; i < quantity; i++) {
                const s = this.cardSprites[ct][i];
                s.targetX = dx;
                const cardDisplayHeight = 72 * (this.cardWidth / 48);
                const shellHeight = this.height - this.SHELL_INSET_Y * 2;
                s.targetY =
                    this.SHELL_INSET_Y +
                    (shellHeight - cardDisplayHeight) / 2;

                dx += this.X_DELTA;
                if (quantity > this.MAX_SOFT && i != quantity - 1) {
                    dx -=
                        ((quantity - this.MAX_SOFT) * this.X_DELTA) / quantity;
                }

                if (ct > 100) {
                    // Dev card
                    const usable = this.developmentCardsUsable[ct - 100];
                    s.cursor = usable ? "pointer" : "default";
                    s.tint = usable ? 0xffffff : 0x666666;
                    s.children.forEach((c) =>
                        c instanceof PIXI.Sprite ? (c.tint = s.tint) : false,
                    );
                }

                if (s.visible == false) {
                    // new card
                    s.x = s.targetX;
                    s.y = s.targetY;

                    for (const g of state.getPendingCardMoves()) {
                        if (
                            g.CardType == ct &&
                            g.GainerOrder === getThisPlayerOrder()
                        ) {
                            let source: PIXI.Container | undefined;

                            if (g.Tile) {
                                source =
                                    board.getBoard().tiles[
                                        board.coordStr(g.Tile.Center)
                                    ].sprite;
                            } else if (g.GiverOrder >= 0) {
                                source = state.players[g.GiverOrder]?.avatar;
                            } else {
                                source = state.bankContainer;
                            }

                            if (source) {
                                const sourcePos = source.getGlobalPosition();
                                const spos = s.getGlobalPosition();
                                s.x += sourcePos.x - spos.x;
                                s.y += sourcePos.y - spos.y;
                            }

                            s.pauseAnim = true;
                            state.setTimerForCardAnim(source, () => {
                                s.pauseAnim = false;
                            });

                            state.deductPendingCardMoves(g);
                            break;
                        }
                    }
                }
                s.visible = true;

                // Add trade ratio overlay
                // console.log(this.showingRatios, this.ratios);
                if (this.showingRatios) {
                    if (
                        (!s.ratioOverlay || s.ratioOverlay.destroyed) &&
                        (this.noRatioStride || (i + 1) % this.ratios[ct] === 0)
                    ) {
                        s.ratioOverlay = this.getRatioOverlay(this.ratios[ct]);
                        s.addChild(s.ratioOverlay);
                    }

                    if (s.ratioOverlay) {
                        s.ratioOverlay.visible = true;
                    }
                }

                if (!this.shouldAnimate || skipAnimation) {
                    s.x = s.targetX;
                }
            }

            dx += (44 * this.cardWidth) / 48;
        };

        for (let c = this.allowWildcard ? 0 : 1; c < this.cards.length; c++) {
            renderCardType(c, this.cards[c]);
        }

        if (this.cardCount() > 0) {
            dx += 10;
        }

        const develBase = 100;
        for (let c = 1; c < this.developmentCards.length; c++) {
            renderCardType(develBase + c, this.developmentCards[c]);
        }

        anim.requestTranslationAnimation(this.getAllSprites(), 6, (curr) => {
            if (!curr && !this.getAllSprites().some((s) => s.animating)) {
                if (!this.shouldAnimate && !this.container.destroyed) {
                    canvas.app.markDirty();
                }
            }
        });
    }

    /**
     * Get a flat list of all sprites in the hand
     */
    private getAllSprites() {
        return Object.values(this.cardSprites).flat();
    }

    /**
     * Get a flat list of all resource sprites in the hand
     */
    private getAllResouceSprites() {
        return Object.keys(this.cardSprites)
            .map((k) => (Number(k) < 100 ? this.cardSprites[Number(k)] : []))
            .flat();
    }

    /**
     * Get a container with x:1
     * @param ratio x ratio
     * @returns
     */
    private getRatioOverlay(ratio: number) {
        const c = new PIXI.Container();
        const r = ratio;
        const color = r == 4 ? 0xaa0000 : r == 3 ? 0x777700 : 0x007700;

        c.addChild(
            new PIXI.Graphics()
                .beginFill(color)
                .drawRoundedRect(48 - 25, 73 - 16, 25, 16, 4),
        );

        const text = new PIXI.Text(`${ratio}:1`, {
            fontSize: 13,
            fontWeight: "bold",
            fill: 0xffffff,
        });
        text.x = 48 - text.width / 2 - 25 / 2;
        text.y = 73 - 16;
        c.addChild(text);
        return c;
    }

    /**
     * Update cards of a type and re-render
     * @param cardType the type of card to update
     * @param quantity delta quantity to add
     */
    public updateCards(cardType: CardType, quantity: number) {
        let cardArray: number[] = this.cards;
        if (cardType > 100) {
            cardArray = this.developmentCards;
            cardType -= 100;
        }

        if (cardArray[cardType] + quantity < 0) {
            return false;
        }
        cardArray[cardType] += quantity;
        this.render();
        return true;
    }

    /**
     * Set cards from number array
     * @param s quantity array
     */
    public setCards(s: number[]) {
        for (const i in s) {
            this.cards[i] = s[i];
        }
        this.render();
    }

    /**
     * Set if development card can be used
     * @param cardType the type of card to update
     * @param usable enable/disable
     */
    public setDevelopmentCardUsable(cardType: number, usable: boolean) {
        this.developmentCardsUsable[cardType] = usable;
    }

    /**
     * Set development cards from number array
     * @param s quantity array
     */
    public setDevelopmentCards(s: number[]) {
        for (const i in s) {
            this.developmentCards[i] = s[i];
        }
    }

    public setRatios(ratios: number[]) {
        for (let i = 1; i <= 8; i++) {
            if (ratios[i] !== this.ratios[i]) {
                this.ratios[i] = ratios[i];

                this.cardSprites[i].forEach((s, si) => {
                    s.ratioOverlay?.destroy({ children: true });

                    if (
                        s.visible &&
                        this.showingRatios &&
                        (this.noRatioStride || (si + 1) % ratios[i] === 0)
                    ) {
                        s.ratioOverlay = this.getRatioOverlay(ratios[i]);
                        s.addChild(s.ratioOverlay);
                        s.ratioOverlay.visible = true;
                    }
                });
            }
        }
    }

    /** Show the card overlays for all cards */
    public showRatios() {
        this.getAllSprites().forEach((s) => {
            if (s.ratioOverlay) {
                s.ratioOverlay.visible = true;
            }
        });
        this.showingRatios = true;
    }

    /** Hide the card overlays for all cards */
    public hideRatios() {
        this.getAllSprites().forEach((s) => {
            if (s.ratioOverlay) {
                s.ratioOverlay.visible = false;
            }
        });
        this.showingRatios = false;
    }

    public get interactive() {
        return this._interactive;
    }

    public set interactive(val: boolean) {
        this._interactive = val;
        this.getAllResouceSprites().forEach((s) => (s.interactive = val));
    }
}

/**
 * Render hand of player from secret state
 * @param secret player secret state
 */
export function renderPlayerHand(secret: tsg.PlayerSecretState) {
    // Bigger window than others for dev cards
    const WINDOW_WIDTH = computeHandWidth(canvas.getWidth());
    const WINDOW_HEIGHT = getHandWindowHeight();

    if (
        !handWindow ||
        handWindow.container.destroyed ||
        handWindowWidth !== WINDOW_WIDTH
    ) {
        handWindow?.container.destroy({ children: true });
        handWindow = new HandWindow(
            canvas.app.stage,
            WINDOW_WIDTH,
            WINDOW_HEIGHT,
        );
        handWindow.allowWildcard = true;
        handWindow.showWildcardCount = false;
        handWindowWidth = WINDOW_WIDTH;
        const handPos = computeHandPosition({
            canvasHeight: canvas.getHeight(),
            handHeight: WINDOW_HEIGHT,
        });
        handWindow.container.x = handPos.x;
        handWindow.container.y = handPos.y;
        handWindow.clickCallback = cardClick;
        handWindow.container.visible = !isSpectator();
    }

    // Store actual cards
    for (const c in secret.Cards) {
        const ct = <CardType>Number(c);
        currentCards[ct] = secret.Cards[ct] ?? 0;
    }

    // Development cards
    handWindow.developmentCards.fill(0);
    for (const c of secret.DevelopmentCards) {
        if (c === undefined) continue;
        const type = c & ~(1 << 15);
        const canUse = (c & (1 << 15)) > 0;
        handWindow.developmentCards[type]++;
        handWindow.setDevelopmentCardUsable(type, canUse);
    }

    // Skip if player is trading
    if (!trade.hasOffer() && !trade.handlingSelectCardsAction) {
        // Resource cards
        handWindow?.setCards(JSON.parse(JSON.stringify(currentCards)));
    }
    trade.syncHandWildcard();

    handWindow.render();

    // Dev card Confirmation
    if (!devConfirmationWindow || devConfirmationWindow.destroyed) {
        devConfirmationWindow = new PIXI.Container();
        const confirmPos = computeDevConfirmationPosition({
            canvasHeight: canvas.getHeight(),
            handHeight: WINDOW_HEIGHT,
        });
        devConfirmationWindow.x = confirmPos.x;
        devConfirmationWindow.y = confirmPos.y;
        devConfirmationWindow.visible = false;

        devConfirmationYesNoWindow = new windows.YesNoWindow(
            getHandConfig().devConfirmationCardWidth +
                getHandConfig().devConfirmationButtonGap,
            0,
        )
            .onYes(() => {
                devConfirmationWindow.visible = false;
                getCommandHub().useDevelopmentCard(usingDevCardType);
                canvas.app.markDirty();
            })
            .onNo(() => {
                usingDevCardType = 0;
                devConfirmationWindow.visible = false;
                canvas.app.markDirty();
            })
            .render();

        devConfirmationWindow.addChild(devConfirmationYesNoWindow.container);
        canvas.app.stage.addChild(devConfirmationWindow);
    }
}

/**
 * Reset the hand window
 */
export function resetWindow() {
    canvas.app.markDirty();
    handWindow?.setCards(currentCards);
    trade.syncHandWildcard();
    if (devConfirmationWindow) devConfirmationWindow.visible = false;
}

/**
 * Click callback for card sprites
 * @param cardType card type
 */
function cardClick(cardType: number) {
    canvas.app.markDirty();

    if (cardType < 100) {
        trade.addToCurrentOffer(cardType);
        return;
    }

    cardType -= 100;

    usingDevCardType = cardType;
    devConfirmationWindow.visible = true;

    if (devConfirmationSprite && !devConfirmationSprite.destroyed) {
        devConfirmationSprite?.destroy();
    }
    devConfirmationSprite = new PIXI.Sprite();
    getCardTexture(
        cardType + 100,
        devConfirmationSprite,
        getHandConfig().devConfirmationCardWidth,
        4,
    );
    devConfirmationWindow.addChild(devConfirmationSprite);
    layoutDevConfirmationControls();

    const usable = handWindow!.developmentCardsUsable[cardType];
    devConfirmationYesNoWindow.yesEnabled = usable;
}

/**
 * Get tooltip text for development card
 * @param type development card type
 */
function getDevCardText(type: DevelopmentCardType) {
    switch (type) {
        case DevelopmentCardType.Knight:
            return "Knight: Move the Robber and steal 1 resource card from a player next to it. Counts toward Largest Army.";
        case DevelopmentCardType.VictoryPoint:
            return "Victory Point: Worth 1 Victory Point, kept hidden until it wins you the game.";
        case DevelopmentCardType.Monopoly:
            return "Monopoly: Name a resource. Every other player gives you all of their cards of that resource.";
        case DevelopmentCardType.RoadBuilding:
            return "Road Building: Place 2 new roads for free.";
        case DevelopmentCardType.YearOfPlenty:
            return "Year of Plenty: Take any 2 resource cards from the bank.";

        case DevelopmentCardType.ProgressPaperAlchemist:
            return "Alchemist: Choose the next dice roll to your convenience";
        case DevelopmentCardType.ProgressPaperCrane:
            return "Crane: Build a city improvement for 1 commodity less";
        case DevelopmentCardType.ProgressPaperEngineer:
            return "Engineer: Build 1 city wall for free";
        case DevelopmentCardType.ProgressPaperInventor:
            return "Inventor: Swap two black numbers on the board except 2 and 12";
        case DevelopmentCardType.ProgressPaperIrrigation:
            return "Irrigation: Take 2 grain for each fields hex next to your settlements or cities";
        case DevelopmentCardType.ProgressPaperMedicine:
            return "Medicine: Upgrade a settlement to a city for 2 ore and 1 grain";
        case DevelopmentCardType.ProgressPaperMining:
            return "Mining: Take 2 ore for each mountains hex next to your settlements or cities";
        case DevelopmentCardType.ProgressPaperPrinter:
            return "Printer: 1 Victory Point that stays with you";
        case DevelopmentCardType.ProgressPaperRoadBuilding:
            return "Road Building: Place 2 new roads for free.";
        case DevelopmentCardType.ProgressPaperSmith:
            return "Smith: Promote 2 knights for free";

        case DevelopmentCardType.ProgressClothCommercialHarbor:
            return "Commercial Harbor: Force each player to trade one commodity for one resource";
        case DevelopmentCardType.ProgressClothMasterMerchant:
            return "Master Merchant: Peek and steal two cards from a player with more points";
        case DevelopmentCardType.ProgressClothMerchant:
            return "Merchant: Obtain 2:1 trade for any tile and a victory point while held";
        case DevelopmentCardType.ProgressClothMerchantFleet:
            return "Merchant Fleet: Obtain 2:1 trade for any card type for one turn";
        case DevelopmentCardType.ProgressClothResourceMonopoly:
            return "Resource Monopoly: Name a resource; every player gives you up to 2 of it";
        case DevelopmentCardType.ProgressClothTradeMonopoly:
            return "Trade Monopoly: Name a commodity; every player gives you 1 of it";

        case DevelopmentCardType.ProgressCoinBishop:
            return "Bishop: Move the Robber and steal 1 card from each player next to it";
        case DevelopmentCardType.ProgressCoinConstitution:
            return "Constitution: 1 Victory Point that stays with you";
        case DevelopmentCardType.ProgressCoinDeserter:
            return "Deserter: Another player removes 1 of their knights and you place one of equal strength";
        case DevelopmentCardType.ProgressCoinDiplomat:
            return "Diplomat: Remove one road of any player. If you remove your own road, you may place it elsewhere.";
        case DevelopmentCardType.ProgressCoinIntrigue:
            return "Intrigue: Displace an opponent's knight that touches your road";
        case DevelopmentCardType.ProgressCoinSaboteur:
            return "Saboteur: Force all players with equal or more points to discard half their cards";
        case DevelopmentCardType.ProgressCoinSpy:
            return "Spy: Look at a player's progress cards and take 1";
        case DevelopmentCardType.ProgressCoinWarlord:
            return "Warlord: Activate all your knights for free";
        case DevelopmentCardType.ProgressCoinWedding:
            return "Wedding: Force all players with more points to gift you 2 cards of their choice";

        default:
            return "";
    }
}
