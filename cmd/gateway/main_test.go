package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
)

func backend(name string) *httptest.Server {
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, name+" "+r.URL.RequestURI())
	}))
}

func TestGatewayRoutes(t *testing.T) {
	ui, game := backend("ui"), backend("game")
	defer ui.Close()
	defer game.Close()
	u, _ := url.Parse(ui.URL)
	g, _ := url.Parse(game.URL)
	gw := httptest.NewServer(newHandler(u, g))
	defer gw.Close()

	cases := map[string]string{
		"/":                   "ui /",
		"/lobby?x=1":          "ui /lobby?x=1",
		"/gsx":                "ui /gsx",
		"/gs/games":           "game /games",
		"/gs/socket?id=a&t=b": "game /socket?id=a&t=b",
		"/gs":                 "game /",
	}
	for path, want := range cases {
		res, err := http.Get(gw.URL + path)
		if err != nil {
			t.Fatal(err)
		}
		body, _ := io.ReadAll(res.Body)
		res.Body.Close()
		if string(body) != want {
			t.Errorf("%s: got %q, want %q", path, body, want)
		}
	}
}
