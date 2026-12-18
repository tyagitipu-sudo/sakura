/*
 * Builds the openly licensed board and card art used by the game.
 *
 * Inputs (devDependencies, see package.json):
 *   - kenney-hexagon-pack: terrain tiles by Kenney (CC0)
 *   - @iconify-json/twemoji: Twemoji resource icons (CC BY 4.0)
 *   - @iconify-json/game-icons: game-icons.net icons (CC BY 3.0)
 *
 * Outputs (committed, run again only when changing the art):
 *   - assets/runtime/base/board/textures/tile-{desert,wood,brick,wool,wheat,ore}.png
 *   - assets/runtime/base/cards/decks/{resource,development}.svg
 *
 * Usage: npm run assets:build-open-art
 * Credits for all of this art are listed on the /credits page.
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const uiRoot = path.resolve(__dirname, "..");
const nodeModules = path.join(uiRoot, "node_modules");
const texturesDir = path.join(uiRoot, "assets", "runtime", "base", "board", "textures");
const decksDir = path.join(uiRoot, "assets", "runtime", "base", "cards", "decks");

const twemoji = JSON.parse(
    fs.readFileSync(path.join(nodeModules, "@iconify-json/twemoji/icons.json"), "utf8"),
);
const gameIcons = JSON.parse(
    fs.readFileSync(path.join(nodeModules, "@iconify-json/game-icons/icons.json"), "utf8"),
);

function iconBody(set, name) {
    const icon = set.icons[name];
    if (!icon) {
        throw new Error(`missing icon ${name}`);
    }
    return icon.body;
}

function iconSize(set, name) {
    const icon = set.icons[name];
    return { width: icon.width || set.width || 16, height: icon.height || set.height || 16 };
}

/** Place an icon's body in a box (x, y, size) of the target SVG. */
function placeIcon(set, name, x, y, size, extraAttrs = "") {
    const { width, height } = iconSize(set, name);
    const scale = size / Math.max(width, height);
    return `<g transform="translate(${x} ${y}) scale(${scale})" ${extraAttrs}>${iconBody(set, name)}</g>`;
}

// Terrain: Kenney Hexagon Pack frame -> resource. Pasture and fields are
// recoloured (CC0 allows edits) so every resource has a distinct colour.
const TILE_WIDTH = 345; // regular pointy hex, 0.35 scale in board.ts gives ~121px
const TILE_HEIGHT = 398;
const tiles = {
    // Forest is dark green and pasture is a light green, tree-less meadow with sheep
    // so the two green terrains are easy to tell apart at a glance.
    wood: {
        frame: "tile12", // grass_12, forest
        icon: "wood",
        tint: { a: [0.42, 0.52, 0.45], b: [0, 0, 0] },
    },
    brick: { frame: "tile77", icon: "brick" }, // mars_18, hills
    wool: {
        frame: "tile5", // grass_05, open pasture
        icon: "ewe",
        tint: { a: [0.35, 0.4, 0.35], b: [160, 175, 120] },
        decor: [
            { icon: "ewe", x: 46, y: 214, size: 54 },
            { icon: "ewe", x: 246, y: 226, size: 50 },
            { icon: "ewe", x: 150, y: 300, size: 46 },
        ],
    },
    wheat: {
        frame: "tile49", // sand_07, fields
        icon: "sheaf-of-rice",
        tint: { a: [0.572, 0.569, 0.664], b: [99, 81, 6] },
    },
    ore: { frame: "tile39", icon: "rock" }, // dirt_18, mountains
    desert: { frame: "tile56" }, // sand_14
};

async function buildTile(name, spec) {
    const src = path.join(nodeModules, "kenney-hexagon-pack/assets/3x", `${spec.frame}@3x.png`);
    let img = sharp(src).resize(TILE_WIDTH, TILE_HEIGHT, { fit: "fill" });
    if (spec.tint) {
        img = img.linear(spec.tint.a, spec.tint.b);
    }
    const composites = [];
    if (spec.icon) {
        // A soft badge behind the icon, above the number token (which sits
        // just below the tile centre).
        const size = 104;
        const icon = 76;
        const { width, height } = iconSize(twemoji, spec.icon);
        const pad = (size - icon) / 2;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 2}" fill="#ffffff" fill-opacity="0.6"/><g transform="translate(${pad} ${pad}) scale(${icon / Math.max(width, height)})">${iconBody(twemoji, spec.icon)}</g></svg>`;
        composites.push({
            input: await sharp(Buffer.from(svg)).png().toBuffer(),
            left: Math.round((TILE_WIDTH - size) / 2),
            top: 58,
        });
    }
    for (const d of spec.decor || []) {
        const { width, height } = iconSize(twemoji, d.icon);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${d.size}" height="${d.size}" viewBox="0 0 ${d.size} ${d.size}"><g transform="scale(${d.size / Math.max(width, height)})">${iconBody(twemoji, d.icon)}</g></svg>`;
        composites.push({
            input: await sharp(Buffer.from(svg)).png().toBuffer(),
            left: d.x,
            top: d.y,
        });
    }
    const base = await img.png().toBuffer();
    await sharp(base)
        .composite(composites)
        .png({ compressionLevel: 9 })
        .toFile(path.join(texturesDir, `tile-${name}.png`));
}

// Cards keep the existing 292x406 frame so hand and bank layouts are unchanged.
const CARD_W = 292;
const CARD_H = 406;

function cardSvg({ color, dark, set, icon, label, iconColor }) {
    const iconBox = 176;
    const iconY = label ? 92 : 115;
    const fill = iconColor ? `fill="${iconColor}" color="${iconColor}"` : "";
    const text = label
        ? `<text x="${CARD_W / 2}" y="352" text-anchor="middle" font-family="Figtree, Segoe UI, Helvetica, Arial, sans-serif" font-size="34" font-weight="800" fill="#ffffff">${label}</text>`
        : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
<rect x="3" y="3" width="${CARD_W - 6}" height="${CARD_H - 6}" rx="26" fill="url(#g)" stroke="#ffffff" stroke-opacity="0.9" stroke-width="6"/>
<circle cx="${CARD_W / 2}" cy="${iconY + iconBox / 2}" r="116" fill="#ffffff" fill-opacity="0.22"/>
${placeIcon(set, icon, (CARD_W - iconBox) / 2, iconY, iconBox, fill)}
${text}
</svg>
`;
}

const resourceCards = {
    wood: { color: "#3f9b4a", dark: "#256b31", icon: "wood" },
    brick: { color: "#d4693f", dark: "#9c4223", icon: "brick" },
    wool: { color: "#f1ead6", dark: "#b9a983", icon: "ewe" },
    wheat: { color: "#f2c94c", dark: "#c99a1c", icon: "sheaf-of-rice" },
    ore: { color: "#8e9aa8", dark: "#5d6875", icon: "rock" },
};

const DEV = { color: "#7a5cc2", dark: "#4f3790" };
const devCards = {
    knight: { icon: "visored-helm", label: "Knight" },
    "victory-point-card": { icon: "laurel-crown", label: "Victory Point" },
    "road-building": { icon: "stone-path", label: "Road Building" },
    "year-of-plenty": { icon: "cornucopia", label: "Year of Plenty" },
    monopoly: { icon: "crown-coin", label: "Monopoly" },
    "development-card-back": { icon: "scroll-unfurled" },
};

async function main() {
    for (const [name, spec] of Object.entries(tiles)) {
        await buildTile(name, spec);
    }
    for (const [name, spec] of Object.entries(resourceCards)) {
        fs.writeFileSync(path.join(decksDir, `${name}.svg`), cardSvg({ ...spec, set: twemoji }));
    }
    for (const [name, spec] of Object.entries(devCards)) {
        fs.writeFileSync(
            path.join(decksDir, `${name}.svg`),
            cardSvg({ ...DEV, ...spec, set: gameIcons, iconColor: "#ffffff" }),
        );
    }
    console.log("open art built");
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
