/**
 * Builds the websocket URL for a game server.
 *
 * `gameServer` is either a full address ("http://192.168.1.5:8090") or a
 * path on the page's own address ("/gs"). The path form is used when the
 * UI and the game server sit behind one gateway (see cmd/gateway), which is
 * how friends join over an internet link.
 */
export function gameSocketUrl(gameServer: string, query: string): string {
    if (gameServer.startsWith("/")) {
        const { protocol, host } = window.location;
        const proto = protocol === "https:" ? "wss" : "ws";
        return `${proto}://${host}${gameServer}/socket?${query}`;
    }
    const proto = gameServer.includes("https") ? "wss" : "ws";
    const hostAndPath = gameServer.replace(/^https?\:\/\//i, "");
    return `${proto}://${hostAndPath}/socket?${query}`;
}
