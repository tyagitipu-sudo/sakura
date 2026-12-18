import { FunctionComponent, useCallback, useEffect } from "react";
import * as canvas from "../src/canvas";
import { cleanupGameOver } from "../src/game-over";
import { isBrowser } from "../utils";
import { SOCKET_STATE } from "../src/sock";
import { useGameSession } from "../hooks/gameSession";

const Pixi: FunctionComponent<{ gameId: string; order: number }> = ({
    gameId,
    order,
}) => {
    let allowRender = true;
    const { socketState, setInit, gameExists } = useGameSession(gameId, order);

    useEffect(() => {
        const { body, documentElement } = document;
        const prevBodyOverflow = body.style.overflow;
        const prevHtmlOverflow = documentElement.style.overflow;

        body.style.overflow = "hidden";
        documentElement.style.overflow = "hidden";

        return () => {
            body.style.overflow = prevBodyOverflow;
            documentElement.style.overflow = prevHtmlOverflow;
            cleanupGameOver();
        };
    }, []);

    const divRef = useCallback((node: any) => {
        if (isBrowser && node !== null && allowRender) {
            setInit(false);
            allowRender = false;

            canvas.cleanup(() => {
                canvas.initialize(node, () => {
                    setInit(true);
                    allowRender = true;
                });
            });
        }
    }, []);

    if (socketState == SOCKET_STATE.ERROR) return <div />;

    return (
        <div
            ref={divRef}
            className="relative m-auto pixi flex content-center justify-center overflow-hidden touch-none select-none"
            style={{ overscrollBehavior: "contain" }}
        />
    );
};

export default Pixi;
