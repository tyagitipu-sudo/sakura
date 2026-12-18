import * as PIXI from "pixi.js";
import * as canvas from "./canvas";
import * as ws from "./ws";
import * as buttons from "./buttons";
import { buildHUDLayout } from "./hud/layoutEngine";
import type { HUDFrame, HUDLayoutResult } from "./hud/types";
import {
    computeChatLanePosition,
    computeChatPopupPosition,
    computeChatWindowPosition,
} from "./hudLayout";
import { sound } from "@pixi/sound";
import { getBottomDockConfig, getChatConfig } from "./uiConfig";
import {
    createDockPanel,
    createPanelBodyTextStyle,
    createPanelTitleTextStyle,
} from "./uiDock";

type Message = { text: string; color: string };

let windowSprite: PIXI.Container;
let inputBox: HTMLInputElement;
let scrollOffset = 0;
let chatLane: PIXI.Container;
let unreadDot: PIXI.Graphics;
const messages: Message[] = [];
const CHAT_HEADER_HEIGHT = 30;
const CHAT_TITLE_NAME = "chat-title";
let syncInputLayout: (() => void) | null = null;

function toCssHex(color: number) {
    return `#${color.toString(16).padStart(6, "0")}`;
}

function getCurrentHUDLayout() {
    return buildHUDLayout({
        canvasWidth: canvas.getWidth(),
        canvasHeight: canvas.getHeight(),
    });
}
// [
//     {
//         text: "meew: Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry's standard dummy text ever since the 1500s, when an unknown printer took a galley of type and scrambled it to make a type specimen book.",
//         color: "green",
//     },
//     { text: "BUNEEE: bleh bleh bleh bleh", color: "orange" },
//     { text: "rajuRastogi: I have no idea what is going on", color: "red" },
//     {
//         text: "bluePirate: The color of the sky is really extremely blue",
//         color: "blue",
//     },
//     { text: "meew: Hodor Hodor", color: "green" },
//     { text: "BUNEEE: bleh bleh bleh bleh", color: "orange" },
//     { text: "rajuRastogi: orange will not win now", color: "red" },
// ];

/**
 * Creates a new chat window.
 */
export function initialize() {
    if (windowSprite && !windowSprite.destroyed) {
        windowSprite.destroy();
    }

    const chatConfig = getChatConfig();

    windowSprite = createDockPanel({
        width: chatConfig.windowWidth,
        height: chatConfig.windowHeight,
        headerHeight: CHAT_HEADER_HEIGHT,
    });
    // Solid backing so the game log underneath does not show through.
    {
        const backing = new PIXI.Graphics();
        backing.beginFill(getBottomDockConfig().panel.fill, 1);
        backing.drawRoundedRect(2, 2, chatConfig.windowWidth - 4, chatConfig.windowHeight - 4, 10);
        backing.endFill();
        windowSprite.addChildAt(backing, 0);
    }
    windowSprite.pivot.x = chatConfig.windowWidth;
    windowSprite.pivot.y = chatConfig.windowHeight;
    const chatWindowPos = computeChatWindowPosition({
        canvasWidth: canvas.getWidth(),
        canvasHeight: canvas.getHeight(),
    });
    windowSprite.x = chatWindowPos.x;
    windowSprite.y = chatWindowPos.y;
    windowSprite.interactive = true;
    windowSprite.zIndex = 2000;
    windowSprite.sortableChildren = true;
    canvas.app.stage.addChild(windowSprite);

    // Title in the header strip, so the header does not read as an empty box.
    {
        const title = new PIXI.Text(
            "Chat",
            createPanelTitleTextStyle({ fontSize: 14 }),
        );
        title.name = CHAT_TITLE_NAME;
        title.anchor.set(0, 0.5);
        title.x = 14;
        title.y = 4 + CHAT_HEADER_HEIGHT / 2;
        title.zIndex = 30;
        windowSprite.addChild(title);
    }

    renderMessages();

    // HTML input box
    inputBox = document.createElement("input");
    inputBox.disabled = ws.isSpectator();
    inputBox.type = "text";
    inputBox.className = "chat-input";
    inputBox.placeholder = "Type a message and press Enter";
    inputBox.maxLength = 300;
    inputBox.autocomplete = "off";
    inputBox.style.position = "absolute";
    inputBox.style.boxSizing = "border-box";
    inputBox.style.outline = "none";
    inputBox.style.margin = "0";
    inputBox.style.zIndex = "20";
    inputBox.style.backgroundColor = toCssHex(getBottomDockConfig().panel.fill);
    inputBox.style.color = toCssHex(getBottomDockConfig().panel.bodyText);
    inputBox.style.fontFamily = getBottomDockConfig().panel.fontFamily;

    const resize = () => {
        const ratio = canvas.getScaleRatio();
        const layout = getCurrentHUDLayout();
        const inputFrame = layout.widgets.chatInput!;
        const panel = getBottomDockConfig().panel;
        inputBox.style.height = `${inputFrame.height * ratio}px`;
        inputBox.style.width = `${inputFrame.width * ratio}px`;
        inputBox.style.left = `${inputFrame.x * ratio}px`;
        inputBox.style.top = `${inputFrame.y * ratio}px`;
        inputBox.style.bottom = "auto";
        inputBox.style.right = "auto";
        inputBox.style.fontSize = `${14 * ratio}px`;
        inputBox.style.lineHeight = `${(inputFrame.height - 4) * ratio}px`;
        inputBox.style.padding = `0 ${getChatConfig().inputHorizontalPadding * ratio}px`;
        inputBox.style.borderRadius = `${4 * ratio}px`;
        inputBox.style.border = `${getChatConfig().inputBorderWidth * ratio}px solid ${toCssHex(panel.headerBorder)}`;
    };
    syncInputLayout = resize;
    resize();
    window.addEventListener("resize", resize);

    document.body.querySelector(".chat-input")?.remove();
    document.querySelector("div.pixi")?.appendChild(inputBox);

    inputBox.addEventListener("keydown", (e) => {
        const val = inputBox.value.trim();
        if (val && e.key.includes("Enter")) {
            ws.getCommandHub().sendChatMessage(inputBox.value);
            inputBox.value = "";
            renderMessages();
        }
    });

    windowSprite.on("removed", () => {
        syncInputLayout = null;
        inputBox.remove();
        window.removeEventListener("resize", resize);
    });

    /* TODO: fix scrolling for PIXI v7
    (canvas.app.view as HTMLCanvasElement).addEventListener("mousewheel", (e: any) => {
        const ratio = canvas.getScaleRatio();
        const hit = canvas.app.renderer.plugins.interaction.hitTest({
            x: e.offsetX / ratio,
            y: e.offsetY / ratio,
        });

        if (hit === windowSprite) {
            e.stopPropagation();
            scrollOffset -= 1 * Math.sign(e.deltaY);
            if (scrollOffset < 0) {
                scrollOffset = 0;
            } else {
                renderMessages();
            }
        }
    });
    */

    // Hide initially
    setVisible(false);

    // Close button
    {
        const btn = buttons.getButtonSprite(buttons.ButtonType.No, 25, 25);
        btn.setEnabled(true);
        btn.pivot.x = 25;
        btn.zIndex = 30;
        btn.x = chatConfig.windowWidth - 3;
        btn.y = 3;
        windowSprite.addChild(btn);
        btn.on("pointerdown", () => setVisible(false));
    }

    // Chat button
    {
        chatLane = new PIXI.Container();
        chatLane.interactive = true;
        chatLane.cursor = "pointer";
        chatLane.zIndex = 1000;
        chatLane.hitArea = new PIXI.Rectangle(
            0,
            0,
            chatConfig.laneWidth,
            chatConfig.laneHeight,
        );

        const bg = createDockPanel({
            width: chatConfig.laneWidth,
            height: chatConfig.laneHeight,
            headerHeight: Math.max(18, chatConfig.laneHeight - 8),
        });
        chatLane.addChild(bg);

        const label = new PIXI.Text(
            "Chat",
            createPanelTitleTextStyle({
                fontSize: 14,
            }),
        );
        label.anchor.set(0.5);
        label.x = chatConfig.laneWidth / 2;
        label.y = chatConfig.laneHeight / 2;
        chatLane.addChild(label);

        unreadDot = new PIXI.Graphics();
        unreadDot.beginFill(0xdc2626);
        unreadDot.drawCircle(0, 0, 5);
        unreadDot.endFill();
        unreadDot.x = chatConfig.laneWidth - 14;
        unreadDot.y = chatConfig.laneHeight / 2;
        unreadDot.visible = false;
        chatLane.addChild(unreadDot);

        const lanePos = computeChatLanePosition({
            canvasWidth: canvas.getWidth(),
        });
        chatLane.x = lanePos.x;
        chatLane.y = lanePos.y;

        chatLane.on("pointerdown", () => setVisible(true));
        canvas.app.stage.addChild(chatLane);
    }
}

export function relayout() {
    applyHUDLayout(getCurrentHUDLayout());
    canvas.app.markDirty();
}

export function applyHUDLayout(layout: HUDLayoutResult) {
    const chatWindowFrame = layout.widgets.chatWindow;
    const chatLaneFrame = layout.widgets.chatLane;

    if (windowSprite && !windowSprite.destroyed && chatWindowFrame) {
        windowSprite.x = chatWindowFrame.x + chatWindowFrame.width;
        windowSprite.y = chatWindowFrame.y + chatWindowFrame.height;
    }
    if (chatLane && !chatLane.destroyed && chatLaneFrame) {
        chatLane.x = chatLaneFrame.x;
        chatLane.y = chatLaneFrame.y;
    }
    syncInputLayout?.();
}

export function setFrame(frame: HUDFrame) {
    if (!windowSprite || windowSprite.destroyed) {
        return;
    }
    windowSprite.x = frame.x + frame.width;
    windowSprite.y = frame.y + frame.height;
}

/**
 * Render the current chat messages.
 */
function renderMessages() {
    if (!windowSprite.visible) {
        return;
    }

    const style = createPanelBodyTextStyle({
        wordWrap: true,
        wordWrapWidth: getChatConfig().windowWidth - 20,
    });

    [...windowSprite.children].forEach((c: any) => {
        if (c instanceof PIXI.Text && c.name !== CHAT_TITLE_NAME) {
            c.destroy();
        }
    });

    const windowHeight = getChatConfig().windowHeight;
    const messageBottomInset = getChatConfig().inputHeight + 14;

    let cheight = 0;
    const renderInner = () => {
        let currentOffset = 0;

        for (let i = messages.length - 1; i >= 0; i--) {
            const m = messages[i];
            const newStyle = style.clone();
            newStyle.fill = m.color;

            const measure = PIXI.TextMetrics.measureText(m.text, style);
            let rendered = false;

            for (let j = measure.lines.length - 1; j >= 0; j--) {
                if (currentOffset < scrollOffset) {
                    currentOffset++;
                    continue;
                }

                const text = new PIXI.Text(measure.lines[j], newStyle);
                text.x = 10;
                text.y = windowHeight - messageBottomInset - cheight;
                text.pivot.y = measure.lineHeight;
                text.zIndex = 20;

                cheight += measure.lineHeight;
                if (cheight > windowHeight - messageBottomInset - CHAT_HEADER_HEIGHT - 10) {
                    return;
                }
                windowSprite.addChild(text);
                rendered = true;
            }

            if (rendered) {
                cheight += 4;
            }
        }

        scrollOffset = Math.min(scrollOffset, currentOffset);
    };
    renderInner();

    canvas.app.markDirty();
}

/**
 * Show or hide the chat window.
 * @param visible Chat window visibility
 */
function setVisible(visible: boolean) {
    windowSprite.visible = visible;
    if (visible && unreadDot && !unreadDot.destroyed) {
        unreadDot.visible = false;
    }
    inputBox.style.display = visible ? "block" : "none";
    if (visible && !inputBox.disabled) {
        window.setTimeout(() => inputBox.focus(), 0);
    }
    renderMessages();
    canvas.app.markDirty();
}

/**
 * Show a new chat message.
 * @param msg Chat message
 */
export function chatMessage(msg: Message) {
    messages.push(msg);
    if (!windowSprite?.visible && unreadDot && !unreadDot.destroyed) {
        unreadDot.visible = true;
    }
    sound.play("soundChat");

    const style = createPanelBodyTextStyle({
        fill: msg.color,
        fontSize: 14,
        wordWrap: true,
        wordWrapWidth: 300,
    });
    const measure = PIXI.TextMetrics.measureText(msg.text, style);

    if (windowSprite?.visible) {
        renderMessages();
    } else {
        // Show popup
        const popup = new PIXI.Container();
        const WIDTH = measure.width + 20,
            HEIGHT = measure.height + 10;

        popup.addChild(
            createDockPanel({
                width: WIDTH,
                height: HEIGHT,
            }),
        );

        const text = new PIXI.Text(msg.text, style);
        text.x = 10;
        text.y = 5;
        popup.addChild(text);

        popup.pivot.x = WIDTH;
        popup.pivot.y = HEIGHT / 2;
        const laneY = chatLane?.y || 0;
        const popupPos = computeChatPopupPosition({
            canvasWidth: canvas.getWidth(),
            chatButtonY: laneY + getChatConfig().laneHeight / 2,
        });
        popup.x = popupPos.x;
        popup.y = popupPos.y;
        popup.zIndex = 1001;

        canvas.app.stage.addChild(popup);
        canvas.app.markDirty();

        const time = 2000 + Math.max(3000, msg.text.length * 20);
        setTimeout(() => {
            popup.destroy({ children: true });
            canvas.app.markDirty();
        }, time);
    }
}
