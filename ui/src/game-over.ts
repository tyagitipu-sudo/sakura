import { getThisPlayerOrder, getCommandHub, isSpectator } from "./ws";
import { PlayerState } from "../tsg";
import { getMatchStats, PlayerMatchStats } from "./gameLog";
import * as sounds from "./sounds";

type GameOverMessage = {
    Players: PlayerState[];
    Winner: number;
};

type RematchMessage = {
    id?: string;
    by?: string;
};

const OVERLAY_ID = "sakura-game-over";
let rematchId = "";
let rematchBy = "";

function ordinal(pos: number) {
    switch (pos) {
        case 1:
            return "1st";
        case 2:
            return "2nd";
        case 3:
            return "3rd";
        default:
            return `${pos}th`;
    }
}

function headline(rank: number, winner?: PlayerState) {
    if (isSpectator() || rank <= 0) {
        return winner ? `${winner.Username} wins!` : "Game over";
    }
    return rank === 1 ? "You win!" : `You finished ${ordinal(rank)}`;
}

function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className = "",
    text?: string,
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function svgEl(tag: string, attrs: Record<string, string | number>) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
        node.setAttribute(k, String(v));
    }
    return node;
}

/** Bar chart of dice totals 2..12, with the expected count as a marker. */
function diceChart(dice: number[]) {
    const wrap = el("div", "sakura-go-section");
    const total = dice.reduce((a, b) => a + b, 0);
    wrap.appendChild(el("h3", "sakura-go-subtitle", `Dice rolls (${total})`));

    const W = 440;
    const H = 150;
    const pad = 22;
    const barW = (W - pad * 2) / 11;
    const ways = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
    const expected = (n: number) => (total * ways[n]) / 36;
    const maxV = Math.max(1, ...dice.slice(2), ...[...Array(13).keys()].slice(2).map(expected));

    const svg = svgEl("svg", {
        viewBox: `0 0 ${W} ${H + 20}`,
        class: "sakura-go-dice",
        role: "img",
        "aria-label": "Dice roll distribution",
    });
    for (let n = 2; n <= 12; n++) {
        const x = pad + (n - 2) * barW;
        const h = ((H - 20) * dice[n]) / maxV;
        svg.appendChild(
            svgEl("rect", {
                x: x + 3,
                y: H - h,
                width: barW - 6,
                height: Math.max(h, 0),
                rx: 3,
                fill: n === 7 ? "#c0392b" : "#d4a64a",
            }),
        );
        const ey = H - ((H - 20) * expected(n)) / maxV;
        svg.appendChild(
            svgEl("line", {
                x1: x + 1,
                x2: x + barW - 1,
                y1: ey,
                y2: ey,
                stroke: "#f5ecd7",
                "stroke-width": 2,
                "stroke-dasharray": "4 3",
            }),
        );
        const count = svgEl("text", {
            x: x + barW / 2,
            y: H - h - 4,
            "text-anchor": "middle",
            "font-size": 11,
            fill: "#f5ecd7",
        });
        count.textContent = String(dice[n]);
        svg.appendChild(count);
        const label = svgEl("text", {
            x: x + barW / 2,
            y: H + 15,
            "text-anchor": "middle",
            "font-size": 12,
            "font-weight": 700,
            fill: "#f5ecd7",
        });
        label.textContent = String(n);
        svg.appendChild(label);
    }
    wrap.appendChild(svg);
    wrap.appendChild(
        el("p", "sakura-go-note", "Dashed lines show how often each total is expected."),
    );
    return wrap;
}

function standingsTable(msg: GameOverMessage, stats: Record<number, PlayerMatchStats>) {
    const table = el("table", "sakura-go-table");
    const head = el("tr");
    [
        "",
        "Player",
        "Victory Points",
        "Longest Road",
        "Largest Army",
        "VP cards",
        "Resources received",
        "Dev cards bought",
        "Cards stolen",
        "Cards lost",
    ].forEach((h) => head.appendChild(el("th", "", h)));
    const thead = el("thead");
    thead.appendChild(head);
    table.appendChild(thead);

    const body = el("tbody");
    msg.Players.forEach((p, i) => {
        if (!p) return;
        const s = stats[p.Order];
        const row = el("tr", p.Order === msg.Winner ? "is-winner" : "");
        row.appendChild(el("td", "sakura-go-rank", ordinal(i + 1)));
        const name = el("td", "sakura-go-name");
        const dot = el("span", "sakura-go-dot");
        dot.style.backgroundColor = p.Color || "#888";
        name.appendChild(dot);
        name.appendChild(document.createTextNode(p.Username));
        row.appendChild(name);
        row.appendChild(el("td", "sakura-go-vp", String(p.VictoryPoints ?? 0)));
        row.appendChild(
            el("td", "", `${p.LongestRoad ?? 0}${p.HasLongestRoad ? " ★" : ""}`),
        );
        row.appendChild(
            el("td", "", `${Math.max(0, p.Knights ?? 0)}${p.HasLargestArmy ? " ★" : ""}`),
        );
        row.appendChild(el("td", "", String(Math.max(0, p.DevCardVp ?? 0))));
        row.appendChild(el("td", "", String(s?.resourcesReceived ?? 0)));
        row.appendChild(el("td", "", String(s?.devCardsBought ?? 0)));
        row.appendChild(el("td", "", String(s?.cardsStolen ?? 0)));
        row.appendChild(el("td", "", String(s?.cardsLostToRobber ?? 0)));
        body.appendChild(row);
    });
    table.appendChild(body);
    const wrap = el("div", "sakura-go-section sakura-go-scroll");
    wrap.appendChild(table);
    wrap.appendChild(
        el("p", "sakura-go-note", "★ holds the Longest Road or Largest Army card."),
    );
    return wrap;
}

function goToGame(id: string) {
    window.location.href = `/${encodeURIComponent(id)}`;
}

function renderRematchArea(area: HTMLElement) {
    area.replaceChildren();
    if (!rematchId) return;
    const me = rematchBy && rematchBy === myUsername();
    area.appendChild(
        el(
            "p",
            "sakura-go-note",
            me
                ? "Rematch lobby is ready."
                : `${rematchBy || "A player"} started a rematch with the same settings.`,
        ),
    );
    const button = document.querySelector<HTMLButtonElement>(".sakura-go-rematch-btn");
    if (button) {
        button.disabled = false;
        button.textContent = "Join rematch";
    }
}

let lastPlayers: PlayerState[] = [];
function myUsername() {
    const me = lastPlayers.find((p) => p?.Order === getThisPlayerOrder());
    return me?.Username || "";
}

/**
 * Show the end-of-game screen: standings, awards, match statistics, dice
 * chart and buttons for a rematch or a new game.
 */
export function handleGameOver(msg: GameOverMessage) {
    lastPlayers = msg.Players.filter(Boolean);
    document.getElementById(OVERLAY_ID)?.remove();

    const rank = msg.Players.findIndex((p) => p?.Order === getThisPlayerOrder()) + 1;
    const winner = msg.Players.find((p) => p?.Order === msg.Winner);
    sounds.play(rank === 1 ? sounds.SOUND.WIN : sounds.SOUND.GAME_OVER);

    const overlay = el("div", "sakura-go-overlay");
    overlay.id = OVERLAY_ID;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Game over");

    const panel = el("div", "ui-panel ui-panel-pad sakura-go-panel");
    panel.appendChild(el("h2", "ui-title ui-title-lg sakura-go-title", headline(rank, winner)));
    if (winner && rank !== 1) {
        panel.appendChild(
            el("p", "sakura-go-note", `${winner.Username} won with ${winner.VictoryPoints} Victory Points.`),
        );
    }

    const stats = getMatchStats();
    panel.appendChild(standingsTable(msg, stats.players));
    panel.appendChild(diceChart(stats.dice));

    const rematchArea = el("div", "sakura-go-rematch");
    panel.appendChild(rematchArea);
    renderRematchArea(rematchArea);

    const actions = el("div", "sakura-go-actions");
    if (!isSpectator()) {
        const rematch = el(
            "button",
            "ui-button ui-button-primary sakura-go-rematch-btn",
            rematchId ? "Join rematch" : "Rematch",
        );
        rematch.type = "button";
        rematch.title = "Same players, settings and bots, new board";
        rematch.addEventListener("click", () => {
            if (rematchId) {
                goToGame(rematchId);
                return;
            }
            rematch.disabled = true;
            rematch.textContent = "Creating…";
            getCommandHub()?.requestRematch();
        });
        actions.appendChild(rematch);
    }

    const newGame = el("button", "ui-button ui-button-secondary", "New game");
    newGame.type = "button";
    newGame.title = "Go back to the lobby to set up a different game";
    newGame.addEventListener("click", () => {
        window.location.href = "/lobby";
    });
    actions.appendChild(newGame);

    const close = el("button", "ui-button ui-button-ghost", "View board");
    close.type = "button";
    close.addEventListener("click", () => {
        overlay.classList.add("is-hidden");
        reopen.classList.remove("is-hidden");
    });
    actions.appendChild(close);
    panel.appendChild(actions);
    overlay.appendChild(panel);

    const reopen = el("button", "ui-button ui-button-primary sakura-go-reopen is-hidden", "Results");
    reopen.type = "button";
    reopen.addEventListener("click", () => {
        overlay.classList.remove("is-hidden");
        reopen.classList.add("is-hidden");
    });

    const root = el("div");
    root.id = `${OVERLAY_ID}-root`;
    document.getElementById(root.id)?.remove();
    root.appendChild(overlay);
    root.appendChild(reopen);
    document.body.appendChild(root);
    renderRematchArea(rematchArea);
}

/** The server created (or already had) a rematch lobby. */
export function handleRematch(data: RematchMessage) {
    if (!data?.id) return;
    rematchId = data.id;
    rematchBy = data.by || "";

    // The player who asked goes straight in; everyone else gets a button.
    if (rematchBy && rematchBy === myUsername()) {
        goToGame(rematchId);
        return;
    }
    const area = document.querySelector<HTMLElement>(`#${OVERLAY_ID} .sakura-go-rematch`);
    if (area) {
        renderRematchArea(area);
        document.getElementById(OVERLAY_ID)?.classList.remove("is-hidden");
        document.querySelector(".sakura-go-reopen")?.classList.add("is-hidden");
    }
}

/** Remove the end-of-game screen (e.g. when leaving the game page). */
export function cleanupGameOver() {
    document.getElementById(`${OVERLAY_ID}-root`)?.remove();
    rematchId = "";
    rematchBy = "";
}

// Local development only: lets a browser test open the end-of-game screen
// without playing a whole match.
if (
    typeof window !== "undefined" &&
    process.env.NEXT_PUBLIC_ENVIRONMENT === "local"
) {
    (window as any).__sakuraGameOverDebug = { handleGameOver, handleRematch };
}
