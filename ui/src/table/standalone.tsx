// Entry point for the offline, single-file build of table mode
// (scripts/build-table-standalone.js). Runs from file:// with no server,
// for example on a Raspberry Pi driving a projector.
import { createRoot } from "react-dom/client";

import TableApp from "../../components/table/TableApp";
import dice from "../../public/assets/shared/sound/dice.mp3";
import robber from "../../public/assets/shared/sound/robber.mp3";

const projector = new URLSearchParams(window.location.search).get("view") === "projector";

createRoot(document.getElementById("root")!).render(
    <TableApp ready projector={projector} projectorUrl="?view=projector" sounds={{ dice, robber }} />,
);
