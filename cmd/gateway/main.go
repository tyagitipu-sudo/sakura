// Command gateway puts the web UI and the game server behind one address,
// so a single tunnel link (or one LAN address) serves the whole game.
//
//	/gs/...  -> game server (default http://127.0.0.1:8090), "/gs" removed
//	anything else -> web UI (default http://127.0.0.1:3000)
//
// Websockets pass through both routes. Run the game server with
// SERVER_URL=/gs so browsers reach it through this gateway.
package main

import (
	"flag"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
)

const gameServerPrefix = "/gs"

func mustParse(raw string) *url.URL {
	u, err := url.Parse(raw)
	if err != nil {
		log.Fatalf("bad address %q: %v", raw, err)
	}
	return u
}

func newHandler(ui, game *url.URL) http.Handler {
	uiProxy := httputil.NewSingleHostReverseProxy(ui)
	gameProxy := httputil.NewSingleHostReverseProxy(game)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := r.URL.Path
		if p == gameServerPrefix || strings.HasPrefix(p, gameServerPrefix+"/") {
			r2 := r.Clone(r.Context())
			r2.URL.Path = strings.TrimPrefix(p, gameServerPrefix)
			if r2.URL.Path == "" {
				r2.URL.Path = "/"
			}
			r2.URL.RawPath = ""
			gameProxy.ServeHTTP(w, r2)
			return
		}
		uiProxy.ServeHTTP(w, r)
	})
}

func main() {
	addr := flag.String("addr", ":8080", "address to listen on")
	ui := flag.String("ui", "http://127.0.0.1:3000", "web UI address")
	game := flag.String("game", "http://127.0.0.1:8090", "game server address")
	flag.Parse()

	h := newHandler(mustParse(*ui), mustParse(*game))
	log.Printf("gateway on %s (UI %s, game server %s at %s)", *addr, *ui, *game, gameServerPrefix)
	log.Fatal(http.ListenAndServe(*addr, h))
}
