import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/router";
import { useAnonymousAuth } from "./auth";
import { useGameServer } from "./gameServer";
import { createTransportClient, TransportClient } from "../src/net/transport";
import { adaptWsResponse } from "../src/protocol/adapter";
import { useAppDispatch, useAppSelector } from "../src/store/hooks";
import { SOCKET_STATE } from "../src/sock";
import { createLobbyCommands } from "../src/commands/index";
import {
    clearLobbyConnectionMessages,
    setLobbyDisconnected,
    setLobbyError,
    setServer,
    setSocketState,
} from "../src/store/connectionSlice";
import { applyWsMessage, resetLobbyState } from "../src/store/lobbySlice";
import { gameSocketUrl } from "../utils/socketUrl";

export function useLobbySession(gameId: string | undefined) {
    const [token] = useAnonymousAuth();
    const [gameServer, gameExists] = useGameServer(gameId || "");
    const dispatch = useAppDispatch();
    const router = useRouter();

    const lobbyState = useAppSelector((state) => state.lobby);
    const socketState = useAppSelector((state) => state.connection.socketState);
    const lobbyError = useAppSelector((state) => state.connection.lastError);
    const disconnectedMessage = useAppSelector(
        (state) => state.connection.disconnectedMessage,
    );

    const transportRef = useRef<TransportClient | null>(null);

    useEffect(() => {
        dispatch(resetLobbyState());
        dispatch(clearLobbyConnectionMessages());
    }, [dispatch, gameId]);

    useEffect(() => {
        dispatch(setServer({ gameExists, gameServer }));
    }, [dispatch, gameExists, gameServer]);

    useEffect(() => {
        if (!gameId || !token || !gameServer || !gameExists) {
            return;
        }

        const url = gameSocketUrl(gameServer, `id=${gameId}&token=${token}`);

        const transport = createTransportClient(url, {
            onOpen: () => {
                dispatch(setSocketState(SOCKET_STATE.OPEN));
                createLobbyCommands(transport).initLobby();
            },
            onError: () => {
                dispatch(setSocketState(SOCKET_STATE.ERROR));
            },
            onClose: () => {
                dispatch(setSocketState(SOCKET_STATE.CLOSE));
            },
            onMessage: (msg) => {
                const event = adaptWsResponse(msg);

                switch (event.kind) {
                    case "lobby":
                        dispatch(applyWsMessage(event.payload));
                        return;
                    case "session":
                        if (event.payload.message.includes("E74")) {
                            router.replace("/lobby");
                        }
                        if (event.payload.type === "error") {
                            dispatch(setLobbyError(event.payload.message));
                        } else {
                            dispatch(
                                setLobbyDisconnected(event.payload.message),
                            );
                        }
                        console.error(event.payload.message);
                        if (event.payload.type === "end") {
                            transport.disconnect(1000, "Client closed connection");
                        }
                        return;
                    default:
                        console.error("Unhandled websocket payload", event.payload);
                }
            },
        });

        transportRef.current = transport;
        dispatch(setSocketState(SOCKET_STATE.INIT));
        transport.connect();

        const handleUnload = () => {
            transport.disconnect();
        };

        window.addEventListener("beforeunload", handleUnload);
        return () => {
            window.removeEventListener("beforeunload", handleUnload);
            transport.disconnect();
            transportRef.current = null;
        };
    }, [dispatch, gameExists, gameId, gameServer, router, token]);

    const commands = useMemo(() => {
        if (!transportRef.current) {
            return null;
        }
        return createLobbyCommands(transportRef.current);
    }, [socketState]);

    return {
        lobbyState,
        socketState,
        gameExists,
        gameServer,
        lobbyError,
        disconnectedMessage,
        commands,
        socketRef: transportRef.current?.socketRef,
        disconnect: () => transportRef.current?.disconnect(),
    };
}
