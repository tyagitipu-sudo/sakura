package server

import (
	"errors"
	"log"
	"sakura/entities"
)

const (
	// WsGameRequestTypeRematch asks for a new lobby with the same settings,
	// bots and seat count once the game has ended.
	WsGameRequestTypeRematch string = "rm"

	// MessageTypeRematch tells every client of a finished game where the
	// rematch lobby is. Data: {"id": string, "by": string}.
	MessageTypeRematch string = "rematch"
)

// handleRematch creates (once) a new lobby for a finished game and points
// every connected client at it.
func (ws *WsClient) handleRematch() {
	ws.Hub.Mutex.Lock()
	defer ws.Hub.Mutex.Unlock()

	if !ws.Hub.Game.Initialized || !ws.Hub.Game.GameOver {
		ws.Player.SendMessage(&entities.Message{
			Type: entities.MessageTypeError,
			Data: "the game has not ended yet",
		})
		return
	}

	msg := &entities.Message{
		Type: MessageTypeRematch,
		Data: map[string]string{"id": ws.Hub.RematchID, "by": ws.Player.Username},
	}

	if ws.Hub.RematchID != "" {
		ws.Player.SendMessage(msg)
		return
	}

	id, err := ws.Hub.createRematchHub()
	if err != nil {
		log.Println("rematch:", err)
		ws.Player.SendMessage(&entities.Message{
			Type: entities.MessageTypeError,
			Data: "could not create a rematch",
		})
		return
	}
	ws.Hub.RematchID = id
	msg.Data = map[string]string{"id": id, "by": ws.Player.Username}

	ws.Hub.Clients.Range(func(key, value interface{}) bool {
		c := key.(*WsClient)
		if c.Player != nil && !c.Player.GetIsBot() {
			c.Player.SendMessage(msg)
		}
		return true
	})
}

// createRematchHub starts a lobby that copies this game's settings, uses
// the number of players that just played as its seat count and queues the
// same number of bots.
func (h *WsHub) createRematchHub() (string, error) {
	if h.Server == nil {
		return "", errors.New("no server")
	}

	var id string
	for attempt := 0; attempt < 10; attempt++ {
		candidate, err := GenerateRandomString(4)
		if err != nil {
			return "", err
		}
		if _, exists := h.Server.hubs.Load(candidate); !exists {
			id = candidate
			break
		}
	}
	if id == "" {
		return "", errors.New("could not find a free game id")
	}

	bots := 0
	for _, p := range h.Game.Players {
		if p != nil && p.GetIsBot() {
			bots++
		}
	}

	newHub := h.Server.NewWsHub(id)
	if newHub == nil {
		return "", errors.New("could not create hub")
	}

	newHub.Mutex.Lock()
	defer newHub.Mutex.Unlock()
	newHub.Game.Settings = rematchSettings(h.Game.Settings, len(h.Game.Players))
	newHub.Game.AdvancedSettings = h.Game.AdvancedSettings
	newHub.PendingBots = bots
	newHub.syncSettingsMapDefinition()
	go newHub.StoreSettings()

	return id, nil
}

// rematchSettings copies the finished game's settings for a new lobby.
func rematchSettings(old entities.GameSettings, players int) entities.GameSettings {
	s := old
	s.MapDefn = nil
	if players >= 2 && players <= 6 {
		s.MaxPlayers = players
	}
	s.SpecialBuild = s.MaxPlayers > 4
	return s
}

// addPendingBots fills the seats queued by a rematch once the host is in.
func (h *WsHub) addPendingBots() {
	for h.PendingBots > 0 {
		h.PendingBots--
		if err := h.StartBot(); err != nil {
			h.PendingBots = 0
			return
		}
	}
}
