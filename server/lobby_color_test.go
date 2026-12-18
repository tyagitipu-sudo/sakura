package server

import (
	"sakura/entities"
	"sakura/game"
	"sakura/maps"
	"testing"
)

func newLobbyHostClient(t *testing.T, maxPlayers int) *WsClient {
	t.Helper()
	player, _ := entities.NewPlayer(entities.Base, "host", "host", 0)
	ws := &WsClient{
		Hub: &WsHub{Game: game.Game{
			ID:    "lobby-colors",
			Store: &testGameStore{},
			Settings: entities.GameSettings{
				Mode:          entities.Base,
				MapName:       maps.BaseMapName,
				MapDefn:       maps.GetBaseMap(),
				DiscardLimit:  7,
				VictoryPoints: 10,
				MaxPlayers:    maxPlayers,
				Speed:         entities.Speed60s,
			},
		}},
		Player:         player,
		MessageChannel: make(chan []byte, 64),
	}
	ws.Hub.Register(ws)
	return ws
}

func lobbyColors(h *WsHub) map[string]int {
	seen := map[string]int{}
	h.Clients.Range(func(key, value interface{}) bool {
		seen[key.(*WsClient).Player.Color]++
		return true
	})
	return seen
}

func TestSinglePlayerFillsSixSeatsWithUniqueColors(t *testing.T) {
	ws := newLobbyHostClient(t, 6)
	ws.handleLobby(map[string]interface{}{"t": WsLobbyRequestTypeSinglePlayer})

	if got := ws.Hub.NumClients; got != 6 {
		t.Fatalf("expected 6 seats filled, got %d", got)
	}
	for c, n := range lobbyColors(ws.Hub) {
		if n != 1 {
			t.Fatalf("color %s used %d times", c, n)
		}
	}
}

func TestSetColorRejectsTakenAndAcceptsFree(t *testing.T) {
	ws := newLobbyHostClient(t, 4)
	if err := ws.Hub.StartBot(); err != nil {
		t.Fatal(err)
	}
	var bot *WsClient
	ws.Hub.Clients.Range(func(key, value interface{}) bool {
		if c := key.(*WsClient); c != ws {
			bot = c
		}
		return true
	})

	before := ws.Player.Color
	ws.handleLobby(map[string]interface{}{"t": WsLobbyRequestTypeSetColor, "color": bot.Player.Color})
	if ws.Player.Color != before {
		t.Fatalf("expected taken color to be rejected")
	}

	free := entities.PlayerColors[5]
	ws.handleLobby(map[string]interface{}{"t": WsLobbyRequestTypeSetColor, "color": free})
	if ws.Player.Color != free {
		t.Fatalf("expected color %s, got %s", free, ws.Player.Color)
	}

	ws.handleLobby(map[string]interface{}{"t": WsLobbyRequestTypeSetColor, "color": "#123456"})
	if ws.Player.Color != free {
		t.Fatalf("expected invalid color to be rejected")
	}
}
