import type { NextPage } from "next";
import Head from "next/head";
import { useRouter } from "next/router";

import TableApp from "../components/table/TableApp";

const SOUNDS = {
    dice: "/assets/shared/sound/dice.mp3",
    robber: "/assets/shared/sound/robber.mp3",
};

/** Projector board for in-person games. See docs/GAME_RULES_SPEC.md, "Table mode". */
const TablePage: NextPage = () => {
    const router = useRouter();
    return (
        <>
            <Head>
                <title>Table mode · SAKURA</title>
            </Head>
            <TableApp
                ready={router.isReady}
                projector={router.query.view === "projector"}
                projectorUrl="/table?view=projector"
                sounds={SOUNDS}
            />
        </>
    );
};

export default TablePage;
