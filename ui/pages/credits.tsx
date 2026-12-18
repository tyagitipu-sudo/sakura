import type { NextPage } from "next";
import Header from "../components/header";

type Credit = {
    name: string;
    author: string;
    license: string;
    licenseUrl: string;
    url: string;
    usedFor: string;
};

const credits: Credit[] = [
    {
        name: "Hexagon Pack",
        author: "Kenney (kenney.nl)",
        license: "CC0 1.0",
        licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
        url: "https://kenney.nl/assets/hexagon-pack",
        usedFor:
            "Terrain tiles: forest, hills, pasture, fields, mountains and desert. Forest, pasture and fields are recoloured; sheep on pasture are Twemoji.",
    },
    {
        name: "Twemoji",
        author: "Twitter, Inc. and other contributors",
        license: "CC BY 4.0",
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
        url: "https://github.com/twitter/twemoji",
        usedFor:
            "Resource icons on the terrain tiles and resource cards (wood, brick, wool, wheat, ore).",
    },
    {
        name: "earshot",
        author: "Leon Lin (packaged as @storytype/sounds-earshot)",
        license: "MIT",
        licenseUrl: "https://opensource.org/license/mit",
        url: "https://github.com/Leonxlnx/earshot",
        usedFor:
            "All sound effects: dice, your turn, chat, trade offers and trades, building, cards, robber, game over and win.",
    },
    {
        name: "Recordings behind the sound effects",
        author: "BigSoundBank, Kenney, Mrguff, BlueSiren, OZØNA, SoundsExciting, misjoc, qubodup, paulfabb and Denys (via Freesound and their own sites)",
        license: "CC0 1.0",
        licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
        url: "https://bigsoundbank.com",
        usedFor:
            "earshot renders each effect from these public-domain recordings, for example the dice from BigSoundBank's \"Two dice on wooden table\".",
    },
    {
        name: "game-icons.net",
        author: "Lorc, Delapouite and contributors",
        license: "CC BY 3.0",
        licenseUrl: "https://creativecommons.org/licenses/by/3.0/",
        url: "https://game-icons.net",
        usedFor:
            "Development card icons: visored helm, laurel crown, stone path, cornucopia, crown coin and scroll.",
    },
];

const otherAttributions = [
    {
        text: "Trading card template from OpenGameArt",
        url: "https://opengameart.org/content/trading-card-template",
    },
    {
        text: "Pattern and tree vectors by starline and macrovector on Freepik",
        url: "https://www.freepik.com",
    },
    {
        text: "Fort vector by alexzel on VectorStock",
        url: "https://www.vectorstock.com/royalty-free-vector/fort-ancient-historic-antique-fortress-castle-vector-35423719",
    },
];

const Credits: NextPage = () => {
    return (
        <main>
            <Header />
            <div className="ui-page ui-fade-in">
                <section className="ui-panel ui-panel-pad mt-4 sm:mt-8">
                    <h1 className="ui-title ui-title-lg">Credits</h1>
                    <p className="ui-text-muted mt-2">
                        The board and card art comes from these openly licensed
                        projects. Thank you to their authors.
                    </p>

                    <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                        {credits.map((c) => (
                            <article
                                key={c.name}
                                className="ui-panel rounded-xl px-4 py-4 border border-[color:var(--ui-border-faint)]"
                            >
                                <h2 className="text-lg font-semibold tracking-wide">
                                    <a
                                        href={c.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="underline"
                                    >
                                        {c.name}
                                    </a>
                                </h2>
                                <p className="text-sm mt-1 opacity-90">
                                    by {c.author}
                                </p>
                                <p className="text-sm mt-1">
                                    License:{" "}
                                    <a
                                        href={c.licenseUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="underline"
                                    >
                                        {c.license}
                                    </a>
                                </p>
                                <p className="text-sm mt-3 opacity-90">
                                    {c.usedFor}
                                </p>
                            </article>
                        ))}
                    </div>

                    <h2 className="ui-title mt-8 text-xl">Other art</h2>
                    <ul className="mt-2 list-disc pl-6 text-sm">
                        {otherAttributions.map((a) => (
                            <li key={a.text} className="mt-1">
                                <a
                                    href={a.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="underline"
                                >
                                    {a.text}
                                </a>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </main>
    );
};

export default Credits;
