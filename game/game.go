package game

import (
	"errors"
	"log"
	"math/rand"
	"sakura/entities"
	"sakura/maps"
	"strings"
	"sync"
	"time"
)

type (
	Game struct {
		ID               string
		Mode             entities.GameMode
		Initialized      bool
		Store            Store
		Settings         entities.GameSettings
		AdvancedSettings entities.AdvancedSettings

		DiceState     int
		LastRollWhite int
		LastRollRed   int
		LastRollEvent int

		Bank                 *entities.Bank
		DevelopmentCardOrder []entities.DevelopmentCardType
		NumPlayers           uint16
		Players              []*entities.Player
		Spectators           []*entities.Player
		CurrentPlayer        *entities.Player
		Robber               *entities.Robber
		Pirate               *entities.Pirate
		Merchant             *entities.Merchant
		MerchantFleets       [9]int
		BarbarianPosition    int
		NumBarbarianAttacks  int

		Vertices           map[entities.Coordinate]*entities.Vertex
		Edges              map[entities.EdgeCoordinate]*entities.Edge
		Tiles              map[entities.Coordinate]*entities.Tile
		Graph              *entities.Graph
		Ports              []*entities.Port
		ExtraVictoryPoints *entities.ExtraVictoryPoints

		InitPhase bool
		GameOver  bool

		SpecialBuildPhase   bool
		SpecialBuildStarter *entities.Player

		Ticker       *time.Ticker
		TickerPause  bool
		Paused       bool
		TickerStop   chan bool
		StateSeq     uint64
		TimerVals    TimerValues
		TimerPhaseId uint64
		EventSeq     uint64

		DispCoordMap map[entities.Coordinate]entities.FloatCoordinate

		j  Journal
		ai AI

		OfferCounter  int
		CurrentOffers []*entities.TradeOffer

		DiceStats                  *entities.DiceStats
		ScenarioHooks              ScenarioHookSet
		ScenarioBonusVP            map[*entities.Player]int
		ScenarioLandRegionByTile   map[entities.Coordinate]int
		ScenarioLandMainRegion     int
		ScenarioLandAwarded        map[*entities.Player]map[int]bool
		ScenarioLandHome           map[*entities.Player]map[int]bool
		ScenarioFogTileStack       []entities.TileType
		ScenarioFogNumberStack     []uint16
		ScenarioDesertRegionByTile map[entities.Coordinate]int
		ScenarioDesertMainRegion   int
		ScenarioDesertAwarded      map[*entities.Player]map[int]bool

		mutex       sync.Mutex
		ActionMutex sync.Mutex
	}

	StoreGameState struct {
		ID                 string                        `msgpack:"id"`
		Settings           entities.GameSettings         `msgpack:"s"`
		AdvancedSettings   entities.AdvancedSettings     `msgpack:"as"`
		NumPlayers         uint16                        `msgpack:"n"`
		PlayerStates       []*entities.PlayerState       `msgpack:"ps"`
		PlayerSecretStates []*entities.PlayerSecretState `msgpack:"pss"`
		GameOver           bool                          `msgpack:"g"`
		Winner             int                           `msgpack:"w"`
	}

	Store interface {
		Init(id string) error
		CreateGameIfNotExists(id string) error
		CreateGameStateIfNotExists(id string, state []byte) error
		WriteGameServer(id string) error
		WriteGameStarted(id string) error
		WriteGameFinished(id string) error
		WriteGameCompletedForUser(id string) error
		WriteGamePlayers(id string, numPlayers int32) error
		WriteGameActivePlayers(id string, numPlayers int32, host string) error
		WriteGamePresence(id string, connectedPlayers int32, connectedHumans int32, host string, hostId string, lastHumanSeenAt *time.Time) error
		WriteGameParticipants(id string, participantIds []string) error
		WriteGamePrivacy(id string, private bool) error
		WriteGameSettings(id string, settings []byte) error
		WriteJournalEntries(id string, entries [][]byte) error
		WriteGameEvents(id string, entries [][]byte) error
		WriteGameState(id string, state []byte) error
		WriteGameIdForUser(gameId, userId string, settings *entities.GameSettings) error
		ReadJournal(id string) ([][]byte, error)
		ReadGameEvents(id string) ([][]byte, error)
		ReadLastGameEventSeq(id string) (uint64, error)
		ReadGamePlayers(id string) (int, error)
		ReadUser(id string) (map[string]interface{}, error)
		GetOfficalMapNames() []string
		GetAllMapNamesForUser(userId string, exclude bool) ([]string, error)
		GetMap(name string) *entities.MapDefinition
		CheckIfJournalExists(id string) (bool, error)
		TerminateGame(id string) error
	}

	TimerValues struct {
		// General
		Turn int

		// Game setup
		SettlementPlacement int
		RoadPlacement       int

		// Game events
		Dice int

		// Roll 7
		PlaceRobber          int
		SelectWhoToRob       int
		SelectCardsToDiscard int

		// Action bonuses
		ActionBonusPlaceRoad                         int
		ActionBonusPlaceSettlement                   int
		ActionBonusPlaceCity                         int
		ActionBonusNonTurnStateBoughtDevelopmentCard int
		ActionBonusNonTurnStateAcceptingTrade        int

		// Dev card bonuses
		DevCardNonTurnStatePlaceRobber         int
		DevCardPlace2MoreRoadBuilding          int
		DevCardPlace1MoreRoadBuilding          int
		DevCardSelect2ResourcesForYearOfPlenty int
		DevCardSelect1ResourceForMonopoly      int
	}
)

func timerValuesForSpeed(speed string) TimerValues {
	s := strings.ToLower(strings.TrimSpace(speed))
	s = strings.ReplaceAll(s, " ", "")
	// Timings are aligned with docs/data/catan_timers.json.
	// 15s is an extra-fast local option: it only changes the turn timer and
	// keeps all other categories at the Very Fast tier.
	switch s {
	case entities.Speed15s:
		return TimerValues{
			Turn:                       15,
			SettlementPlacement:        60,
			RoadPlacement:              15,
			Dice:                       10,
			PlaceRobber:                15,
			SelectWhoToRob:             10,
			SelectCardsToDiscard:       20,
			ActionBonusPlaceRoad:       5,
			ActionBonusPlaceSettlement: 5,
			ActionBonusPlaceCity:       5,
			ActionBonusNonTurnStateBoughtDevelopmentCard: 5,
			ActionBonusNonTurnStateAcceptingTrade:        10,
			DevCardNonTurnStatePlaceRobber:               10,
			DevCardPlace2MoreRoadBuilding:                10,
			DevCardPlace1MoreRoadBuilding:                10,
			DevCardSelect2ResourcesForYearOfPlenty:       10,
			DevCardSelect1ResourceForMonopoly:            10,
		}
	case entities.Speed30s:
		return TimerValues{
			Turn:                       30,
			SettlementPlacement:        60,
			RoadPlacement:              15,
			Dice:                       10,
			PlaceRobber:                15,
			SelectWhoToRob:             10,
			SelectCardsToDiscard:       20,
			ActionBonusPlaceRoad:       5,
			ActionBonusPlaceSettlement: 5,
			ActionBonusPlaceCity:       5,
			ActionBonusNonTurnStateBoughtDevelopmentCard: 5,
			ActionBonusNonTurnStateAcceptingTrade:        10,
			DevCardNonTurnStatePlaceRobber:               10,
			DevCardPlace2MoreRoadBuilding:                10,
			DevCardPlace1MoreRoadBuilding:                10,
			DevCardSelect2ResourcesForYearOfPlenty:       10,
			DevCardSelect1ResourceForMonopoly:            10,
		}
	case entities.Speed60s:
		fallthrough
	case entities.NormalSpeed:
		fallthrough
	case entities.FastSpeed:
		return TimerValues{
			Turn:                       60,
			SettlementPlacement:        120,
			RoadPlacement:              30,
			Dice:                       10,
			PlaceRobber:                20,
			SelectWhoToRob:             20,
			SelectCardsToDiscard:       20,
			ActionBonusPlaceRoad:       10,
			ActionBonusPlaceSettlement: 10,
			ActionBonusPlaceCity:       10,
			ActionBonusNonTurnStateBoughtDevelopmentCard: 10,
			ActionBonusNonTurnStateAcceptingTrade:        10,
			DevCardNonTurnStatePlaceRobber:               20,
			DevCardPlace2MoreRoadBuilding:                20,
			DevCardPlace1MoreRoadBuilding:                20,
			DevCardSelect2ResourcesForYearOfPlenty:       20,
			DevCardSelect1ResourceForMonopoly:            20,
		}
	case entities.Speed120s:
		return TimerValues{
			Turn:                       120,
			SettlementPlacement:        180,
			RoadPlacement:              45,
			Dice:                       20,
			PlaceRobber:                40,
			SelectWhoToRob:             40,
			SelectCardsToDiscard:       40,
			ActionBonusPlaceRoad:       20,
			ActionBonusPlaceSettlement: 20,
			ActionBonusPlaceCity:       20,
			ActionBonusNonTurnStateBoughtDevelopmentCard: 20,
			ActionBonusNonTurnStateAcceptingTrade:        20,
			DevCardNonTurnStatePlaceRobber:               40,
			DevCardPlace2MoreRoadBuilding:                40,
			DevCardPlace1MoreRoadBuilding:                40,
			DevCardSelect2ResourcesForYearOfPlenty:       40,
			DevCardSelect1ResourceForMonopoly:            40,
		}
	case entities.Speed200m, "200min":
		return TimerValues{
			Turn:                       12000,
			SettlementPlacement:        18000,
			RoadPlacement:              4500,
			Dice:                       3000,
			PlaceRobber:                3000,
			SelectWhoToRob:             3000,
			SelectCardsToDiscard:       3000,
			ActionBonusPlaceRoad:       3000,
			ActionBonusPlaceSettlement: 3000,
			ActionBonusPlaceCity:       3000,
			ActionBonusNonTurnStateBoughtDevelopmentCard: 3000,
			ActionBonusNonTurnStateAcceptingTrade:        3000,
			DevCardNonTurnStatePlaceRobber:               3000,
			DevCardPlace2MoreRoadBuilding:                3000,
			DevCardPlace1MoreRoadBuilding:                3000,
			DevCardSelect2ResourcesForYearOfPlenty:       3000,
			DevCardSelect1ResourceForMonopoly:            3000,
		}
	case "240s", entities.SlowSpeed:
		return TimerValues{
			Turn:                       240,
			SettlementPlacement:        360,
			RoadPlacement:              90,
			Dice:                       60,
			PlaceRobber:                80,
			SelectWhoToRob:             80,
			SelectCardsToDiscard:       80,
			ActionBonusPlaceRoad:       60,
			ActionBonusPlaceSettlement: 60,
			ActionBonusPlaceCity:       60,
			ActionBonusNonTurnStateBoughtDevelopmentCard: 60,
			ActionBonusNonTurnStateAcceptingTrade:        60,
			DevCardNonTurnStatePlaceRobber:               60,
			DevCardPlace2MoreRoadBuilding:                60,
			DevCardPlace1MoreRoadBuilding:                60,
			DevCardSelect2ResourcesForYearOfPlenty:       60,
			DevCardSelect1ResourceForMonopoly:            60,
		}
	default:
		return timerValuesForSpeed(entities.Speed60s)
	}
}

func (game *Game) Initialize(id string, numPlayers uint16) (*Game, error) {
	game.mutex.Lock()
	defer game.mutex.Unlock()
	if game.Initialized {
		return game, errors.New("already initialized this game")
	}

	defer func() {
		if game.CurrentPlayer != nil {
			game.setCurrentPlayerTimeLeft(game.TimerVals.Turn)
		}
	}()

	gameMode := game.Settings.Mode
	if gameMode != entities.Base && gameMode != entities.CitiesAndKnights && gameMode != entities.Seafarers {
		gameMode = entities.Base
	}

	game.Initialized = true
	game.Mode = gameMode
	game.ID = id
	game.initializeEventSeq()

	// Init
	game.ai.g = game
	game.j.g = game
	game.j.Init()
	if val, err := game.Store.CheckIfJournalExists(id); err == nil && val {
		game.j.playing = true // Prevent anything from being written during init if journal exists
	}
	game.InitPhase = true

	rand.Seed(time.Now().UnixNano())

	game.TimerVals = timerValuesForSpeed(game.Settings.Speed)

	// Dice init
	game.DiceState = 0
	game.LastRollRed = 1
	game.LastRollWhite = 1
	if game.Settings.Mode == entities.CitiesAndKnights {
		game.LastRollEvent = 4
	}
	game.NumPlayers = numPlayers

	// Graph objects
	game.InitGraph()
	game.InitWithGameMode()
	game.DiceStats = &entities.DiceStats{}

	// At this point, all data structures should be initialized
	// Check if journal exists and start processing journal instead if yes
	if game.j.playing {
		game.j.playing = false
		game.InitGraph()
		game.j.Play()
		game.startTicker()
		return game, nil
	}

	// Ensure map name
	if game.Settings.MapDefn == nil {
		game.Settings.MapDefn = maps.GetBaseMap()
	}
	// The standard board is too small for 5-6 players: switch to the
	// extension board automatically. Other maps are left as chosen.
	if entities.IsLargeGame(numPlayers) && game.Settings.MapDefn.Name == maps.BaseMapName {
		game.Settings.MapDefn = maps.GetFiveSixPlayerMap()
		game.Settings.MapName = maps.FiveSixPlayerMapName
	}
	game.configureScenarioHooks()

	// Initialize graph
	err := generateNewMap(game)
	if err != nil {
		game.Initialized = false
		return nil, err
	}
	game.finalizeScenarioSetup()

	game.Ports = make([]*entities.Port, 0)
	game.generatePorts()
	game.startTicker()

	return game, nil
}

func (g *Game) startTicker() {
	if g.Ticker != nil {
		return
	}

	g.Ticker = time.NewTicker(1000 * time.Millisecond)
	g.TickerStop = make(chan bool, 1)
	go g.TickWatcher()
}

func (game *Game) InitWithGameMode() error {
	// Re-call this function
	game.j.WSetAdvancedSettings()
	game.j.WSetGameSettings()

	// Create players
	players, err := entities.GetNewPlayers(game.Mode, game.NumPlayers)
	if err != nil {
		return err
	}
	game.Players = players
	game.CurrentPlayer = players[0]

	// Init bank
	game.Bank, _ = entities.GetNewBankForPlayers(game.Mode, game.NumPlayers)

	// Extra points
	game.ExtraVictoryPoints = &entities.ExtraVictoryPoints{}
	game.SetExtraVictoryPoints()
	game.ScenarioBonusVP = make(map[*entities.Player]int)
	game.ScenarioLandRegionByTile = make(map[entities.Coordinate]int)
	game.ScenarioLandAwarded = make(map[*entities.Player]map[int]bool)
	game.ScenarioLandHome = make(map[*entities.Player]map[int]bool)
	game.ScenarioDesertRegionByTile = make(map[entities.Coordinate]int)
	game.ScenarioDesertAwarded = make(map[*entities.Player]map[int]bool)

	if game.Mode == entities.CitiesAndKnights {
		// Merchant
		game.Merchant = &entities.Merchant{}
		game.MerchantFleets = [9]int{-1, 4, 4, 4, 4, 4, 4, 4, 4}

		// Barbarian
		game.BarbarianPosition = 7
		game.NumBarbarianAttacks = 0
		game.ExtraVictoryPoints.AvailableDefenderPoints = 8
		game.ExtraVictoryPoints.DefenderPoints = make([]*entities.Player, game.ExtraVictoryPoints.AvailableDefenderPoints)

		// Metropolis
		game.ExtraVictoryPoints.Metropolis = make(map[entities.CardType]*entities.Player)
		game.ExtraVictoryPoints.Metropolis[entities.CardTypePaper] = nil
		game.ExtraVictoryPoints.Metropolis[entities.CardTypeCloth] = nil
		game.ExtraVictoryPoints.Metropolis[entities.CardTypeCoin] = nil

		// Bank
		game.j.WDevelopmentCardOrder(game.Bank.DevelopmentCardOrder[entities.CardTypePaper], entities.CardTypePaper)
		game.j.WDevelopmentCardOrder(game.Bank.DevelopmentCardOrder[entities.CardTypeCloth], entities.CardTypeCloth)
		game.j.WDevelopmentCardOrder(game.Bank.DevelopmentCardOrder[entities.CardTypeCoin], entities.CardTypeCoin)
	} else {
		game.BarbarianPosition = -1
		game.j.WDevelopmentCardOrder(game.Bank.DevelopmentCardOrder[0], 0)
	}

	return nil
}

func (game *Game) InitGraph() {
	game.Tiles = make(map[entities.Coordinate]*entities.Tile)
	game.Vertices = make(map[entities.Coordinate]*entities.Vertex)
	game.Edges = make(map[entities.EdgeCoordinate]*entities.Edge)
	game.DispCoordMap = make(map[entities.Coordinate]entities.FloatCoordinate)
	game.Graph = &entities.Graph{
		Tiles:    game.Tiles,
		Vertices: game.Vertices,
		Edges:    game.Edges,
	}
	game.Robber = &entities.Robber{}
	game.Pirate = &entities.Pirate{}
	game.CurrentOffers = make([]*entities.TradeOffer, 0)
}

// Clean up and terminate the game
// Mutex must be locked
func (g *Game) Terminate() {
	log.Println("Terminating Game", g.ID)

	if !g.Initialized {
		return
	}

	g.Initialized = false
	if g.TickerStop != nil {
		select {
		case g.TickerStop <- true:
		default:
		}
	}

	for _, p := range g.Players {
		p.Initialized = false
		if p.PendingAction != nil {
			p.SendExpect(nil)
		}
	}

	g.j.Flush()
}

func (g *Game) HasPlayerPendingAction() bool {
	if g.GameOver {
		return true
	}

	for _, p := range g.Players {
		if p.PendingAction != nil {
			return true
		}
	}
	return false
}

func (g *Game) TickWatcher() {
	i := 0
	for {
		select {
		case <-g.Ticker.C:
			g.Tick()

			i++
			if i > 5 {
				g.j.Flush()
				i = 0
			}
		case <-g.TickerStop:
			if g.Ticker != nil {
				g.Ticker.Stop()
				g.Ticker = nil
			}
			g.TickerStop = nil
			return
		}
	}
}

func (g *Game) Tick() {
	defer g.Unlock()
	if !g.Lock() {
		return
	}

	// Is the ticker running
	if g.TickerPause || g.Paused {
		return
	}

	g.CurrentPlayer.TimeLeft--
	if g.CurrentPlayer.TimeLeft > 0 {
		if g.ai.Tick() {
			return
		}

		if !g.CurrentPlayer.GetIsBot() {
			return
		}
	}

	// Timeout occured

	// Clear pending action
	// The action MUST be a cancelable action
	if g.CurrentPlayer.PendingAction != nil {
		g.CurrentPlayer.ClearExpect()
		g.CurrentPlayer.SendExpect(nil)
		return
	}

	// Check if game is over
	if g.GameOver {
		return
	}

	// Check if need to roll dice
	if g.DiceState == 0 {
		g.RollDice(g.CurrentPlayer, 0, 0)
		return
	}

	// End the turn
	if g.CanEndTurn() == nil {
		g.EndTurn(g.CurrentPlayer)
		return
	}
}

func (g *Game) ReplacePlayer(p *entities.Player) (*entities.Player, error) {
	defer g.Unlock()
	if !g.Lock() {
		return nil, errors.New("game not initialized")
	}

	for _, player := range g.Players {
		if player.Id == p.Id {
			// Re-initialize the player's channel
			close(player.MessageChannel)
			player.MessageChannel = make(chan []byte, 1024)
			return player, nil
		}
	}

	return nil, errors.New("player not found")
}

func (g *Game) AddSpectator(p *entities.Player) error {
	defer g.Unlock()
	if !g.Lock() {
		return errors.New("game not initialized")
	}

	p.Order = 256
	p.IsSpectator = true
	g.Spectators = append(g.Spectators, p)
	g.BroadcastMessage(g.GetSpectatorListMessage())
	return nil
}

func (g *Game) RemoveSpectator(p *entities.Player) error {
	changed := false
	newSlice := make([]*entities.Player, 0)
	for _, pc := range g.Spectators {
		if pc != p {
			newSlice = append(newSlice, pc)
		} else {
			changed = true
		}
	}

	if changed {
		g.Spectators = newSlice
		g.BroadcastMessage(g.GetSpectatorListMessage())
	}

	return nil
}

func (g *Game) GetSpectatorListMessage() *entities.Message {
	res := make([]string, len(g.Spectators))
	for i, s := range g.Spectators {
		res[i] = s.Username
	}

	return &entities.Message{
		Type: entities.MessageTypeSpectatorList,
		Data: res,
	}
}

func (g *Game) SetUsername(p *entities.Player, username string) {
	p.Username = username
	p.Color = entities.GetColorByUsernameOrOrder(username, p.Order)
	g.j.WSetUsername(p, username)

	if len(p.Username) > 0 && p.Username[len(p.Username)-1:] == "*" {
		p.SetIsBot(true)
	}
}

// SetColor sets the piece colour of a player chosen in the lobby.
func (g *Game) SetColor(p *entities.Player, color string) {
	if !entities.IsPlayerColor(color) {
		return
	}
	p.Color = color
	g.j.WSetColor(p, color)
}

func (g *Game) SetId(p *entities.Player, id string) {
	p.Id = id
	g.j.WSetId(p, id)
}

func (g *Game) SendError(err error, p *entities.Player) {
	if err != nil {
		p.SendMessage(&entities.Message{
			Type: entities.MessageTypeError,
			Data: err.Error(),
		})
	}
}

func (g *Game) Lock() bool {
	g.mutex.Lock()
	return g.Initialized
}

func (g *Game) Unlock() {
	g.mutex.Unlock()
}

func (g *Game) GenerateStoreGameState() *StoreGameState {
	storeGameState := &StoreGameState{
		ID:               g.ID,
		Settings:         g.Settings,
		AdvancedSettings: g.AdvancedSettings,
		NumPlayers:       g.NumPlayers,
		GameOver:         g.GameOver,
	}
	storeGameState.PlayerStates = make([]*entities.PlayerState, 0)
	storeGameState.PlayerSecretStates = make([]*entities.PlayerSecretState, 0)

	for _, p := range g.Players {
		playerState := g.GetPlayerState(p)
		playerSecretState := g.GetPlayerSecretState(p)
		storeGameState.PlayerStates = append(storeGameState.PlayerStates, playerState)
		storeGameState.PlayerSecretStates = append(storeGameState.PlayerSecretStates, &playerSecretState)
	}

	return storeGameState
}

func (g *Game) FindPlayerWithUsername(username string) (*entities.Player, error) {
	for _, p := range g.Players {
		if p.Username == username {
			return p, nil
		}
	}

	return nil, errors.New("player not found")
}
