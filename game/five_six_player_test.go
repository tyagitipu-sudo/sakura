package game

import (
	"fmt"
	"sakura/entities"
	"sakura/maps"
	"testing"
)

func buildBaseGameForPlayers(t *testing.T, numPlayers uint16) *Game {
	t.Helper()

	g := &Game{
		Store: &noopStore{},
		Settings: entities.GameSettings{
			Mode:          entities.Base,
			MapName:       maps.BaseMapName,
			MapDefn:       maps.GetBaseMap(),
			VictoryPoints: 10,
			MaxPlayers:    int(numPlayers),
			SpecialBuild:  numPlayers > 4,
			Speed:         entities.Speed60s,
		},
	}
	if _, err := g.Initialize(fmt.Sprintf("five-six-%d", numPlayers), numPlayers); err != nil {
		t.Fatalf("initialize failed: %v", err)
	}
	stopTickerForTest(g)
	return g
}

func countTileTypes(g *Game) map[entities.TileType]int {
	counts := make(map[entities.TileType]int)
	for _, tile := range g.Tiles {
		counts[tile.Type]++
	}
	return counts
}

func TestFiveSixPlayerGamesUseExtensionBoard(t *testing.T) {
	for _, n := range []uint16{5, 6} {
		g := buildBaseGameForPlayers(t, n)

		if g.Settings.MapName != maps.FiveSixPlayerMapName {
			t.Fatalf("%d players: expected map %q, got %q", n, maps.FiveSixPlayerMapName, g.Settings.MapName)
		}
		if len(g.Tiles) != 30 {
			t.Fatalf("%d players: expected 30 hexes, got %d", n, len(g.Tiles))
		}

		counts := countTileTypes(g)
		want := map[entities.TileType]int{
			entities.TileTypeDesert: 2,
			entities.TileTypeWood:   6,
			entities.TileTypeBrick:  5,
			entities.TileTypeWool:   6,
			entities.TileTypeWheat:  6,
			entities.TileTypeOre:    5,
		}
		for tt, c := range want {
			if counts[tt] != c {
				t.Fatalf("%d players: expected %d tiles of type %d, got %d", n, c, tt, counts[tt])
			}
		}

		numbered := 0
		for _, tile := range g.Tiles {
			if tile.Number != 0 {
				numbered++
			}
		}
		if numbered != 28 {
			t.Fatalf("%d players: expected 28 number tokens, got %d", n, numbered)
		}

		if len(g.Ports) != 11 {
			t.Fatalf("%d players: expected 11 harbors, got %d", n, len(g.Ports))
		}
		portTypes := make(map[entities.PortType]int)
		for _, p := range g.Ports {
			portTypes[p.Type]++
		}
		if portTypes[entities.PortTypeAny] != 5 || portTypes[entities.PortTypeWool] != 2 {
			t.Fatalf("%d players: unexpected harbor mix %v", n, portTypes)
		}

		if len(g.Players) != int(n) {
			t.Fatalf("expected %d players, got %d", n, len(g.Players))
		}
	}
}

func TestFourPlayerGameKeepsStandardBoard(t *testing.T) {
	g := buildBaseGameForPlayers(t, 4)
	if g.Settings.MapName != maps.BaseMapName {
		t.Fatalf("expected base map, got %q", g.Settings.MapName)
	}
	if len(g.Tiles) != 19 {
		t.Fatalf("expected 19 hexes, got %d", len(g.Tiles))
	}
	if len(g.Ports) != 9 {
		t.Fatalf("expected 9 harbors, got %d", len(g.Ports))
	}
}

func bankTotals(t *testing.T, g *Game) (int16, int) {
	t.Helper()
	wood := g.Bank.Hand.GetCardDeck(entities.CardTypeWood).Quantity
	for _, ct := range []entities.CardType{entities.CardTypeBrick, entities.CardTypeWool, entities.CardTypeWheat, entities.CardTypeOre} {
		if q := g.Bank.Hand.GetCardDeck(ct).Quantity; q != wood {
			t.Fatalf("expected equal resource supply, card %d has %d vs wood %d", ct, q, wood)
		}
	}
	return wood, len(g.Bank.DevelopmentCardOrder[0])
}

func TestBankAndDevDeckScaleWithPlayerCount(t *testing.T) {
	cases := []struct {
		players   uint16
		resources int16
		devCards  int
		knights   int
	}{
		{4, 19, 25, 14},
		{5, 24, 34, 20},
		{6, 24, 34, 20},
	}

	for _, c := range cases {
		g := buildBaseGameForPlayers(t, c.players)
		resources, devCards := bankTotals(t, g)
		if resources != c.resources {
			t.Fatalf("%d players: expected %d of each resource, got %d", c.players, c.resources, resources)
		}
		if devCards != c.devCards {
			t.Fatalf("%d players: expected %d development cards, got %d", c.players, c.devCards, devCards)
		}

		knights := 0
		for _, card := range g.Bank.DevelopmentCardOrder[0] {
			if card == entities.DevelopmentCardKnight {
				knights++
			}
		}
		if knights != c.knights {
			t.Fatalf("%d players: expected %d knights, got %d", c.players, c.knights, knights)
		}
	}
}

func TestSixPlayerSettlementSpotsAvailable(t *testing.T) {
	g := buildBaseGameForPlayers(t, 6)

	// Every player places two settlements during setup; the board must have
	// plenty of legal spots left for all six.
	spots := g.CurrentPlayer.GetBuildLocationsSettlement(g.Graph, true, false)
	if len(spots) < 12 {
		t.Fatalf("expected at least 12 initial settlement spots, got %d", len(spots))
	}
}
