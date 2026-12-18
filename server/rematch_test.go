package server

import (
	"sakura/entities"
	"testing"
)

func TestRematchSettingsKeepOptionsAndSeatCount(t *testing.T) {
	old := entities.GameSettings{
		Mode:          entities.Base,
		MapName:       "Base",
		VictoryPoints: 12,
		DiscardLimit:  9,
		MaxPlayers:    6,
		Speed:         entities.Speed30s,
	}
	got := rematchSettings(old, 5)
	if got.MaxPlayers != 5 || !got.SpecialBuild {
		t.Fatalf("expected 5 seats with special build, got %d %v", got.MaxPlayers, got.SpecialBuild)
	}
	if got.VictoryPoints != 12 || got.DiscardLimit != 9 || got.Speed != entities.Speed30s {
		t.Fatalf("settings not copied: %+v", got)
	}
}

func TestRematchLobbyAddsQueuedBotsAfterHost(t *testing.T) {
	ws := newLobbyHostClient(t, 4)
	ws.Hub.PendingBots = 3
	ws.handleLobby(map[string]interface{}{"t": WsLobbyRequestTypeInit})

	if got := ws.Hub.NumClients; got != 4 {
		t.Fatalf("expected host plus 3 bots, got %d", got)
	}
	if ws.Player.Order != 0 {
		t.Fatalf("host should keep seat 0")
	}
	if ws.Hub.PendingBots != 0 {
		t.Fatalf("expected queue to be empty")
	}
}
