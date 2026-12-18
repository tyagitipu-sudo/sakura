package game

import (
	"sakura/entities"
	"testing"
)

// startPlayPhase moves a fresh 5-6 player test game past setup so turn order
// rules can be exercised directly.
func startPlayPhase(g *Game) {
	g.InitPhase = false
	g.DiceState = 1
	g.CurrentPlayer = g.Players[0]
	for _, p := range g.Players {
		for _, d := range p.CurrentHand.CardDeckMap {
			d.Quantity = 0
		}
	}
}

func giveDevCardCost(p *entities.Player) {
	p.CurrentHand.UpdateResources(0, 0, 1, 1, 1)
}

func TestSpecialBuildPhaseOffersEveryPlayerWhoCanBuild(t *testing.T) {
	g := buildBaseGameForPlayers(t, 5)
	startPlayPhase(g)

	// Players 2 and 4 can afford a development card; 1 and 3 can't build.
	giveDevCardCost(g.Players[2])
	giveDevCardCost(g.Players[4])

	if err := g.EndTurn(g.Players[0]); err != nil {
		t.Fatalf("end turn: %v", err)
	}
	if !g.SpecialBuildPhase || g.CurrentPlayer != g.Players[2] {
		t.Fatalf("expected special build for player 2, got phase=%v current=%d", g.SpecialBuildPhase, g.CurrentPlayer.Order)
	}
	if !g.GetGameState().SpecialBuildPhase {
		t.Fatal("game state should report the special build phase")
	}

	// No trading of any kind and no playing development cards.
	g.Players[2].CurrentHand.UpdateResources(4, 0, 0, 0, 0)
	bankTrade := &entities.TradeOfferDetails{Give: [9]int{4, 0, 0, 0, 0}, Ask: [9]int{0, 1, 0, 0, 0}}
	if _, err := g.CreateOffer(g.Players[2], bankTrade, "bank"); err == nil {
		t.Fatal("maritime trade must be refused during special build")
	}
	if _, err := g.CreateOffer(g.Players[2], bankTrade, "player"); err == nil {
		t.Fatal("player trade must be refused during special build")
	}
	if err := g.UseDevelopmentCard(g.Players[2], entities.DevelopmentCardKnight); err == nil {
		t.Fatal("development cards must not be played during special build")
	}
	if g.GetPlayerSecretState(g.Players[2]).AllowedActions.Trade {
		t.Fatal("trade button should be off during special build")
	}

	// Buying a development card is allowed.
	before := g.GetBankDevelopmentRemaining()
	if err := g.BuyDevelopmentCard(g.Players[2]); err != nil {
		t.Fatalf("buying a development card should be allowed: %v", err)
	}
	if g.GetBankDevelopmentRemaining() != before-1 {
		t.Fatal("development card was not taken from the deck")
	}

	if err := g.EndTurn(g.Players[2]); err != nil {
		t.Fatalf("pass: %v", err)
	}
	if !g.SpecialBuildPhase || g.CurrentPlayer != g.Players[4] {
		t.Fatalf("expected special build for player 4, got phase=%v current=%d", g.SpecialBuildPhase, g.CurrentPlayer.Order)
	}

	if err := g.EndTurn(g.Players[4]); err != nil {
		t.Fatalf("pass: %v", err)
	}
	if g.SpecialBuildPhase || g.CurrentPlayer != g.Players[1] || g.DiceState != 0 {
		t.Fatalf("expected normal turn for player 1 with dice to roll, got phase=%v current=%d dice=%d",
			g.SpecialBuildPhase, g.CurrentPlayer.Order, g.DiceState)
	}
}

func TestSpecialBuildPhaseSkippedWhenNobodyCanBuild(t *testing.T) {
	g := buildBaseGameForPlayers(t, 6)
	startPlayPhase(g)
	// The player whose turn ends is never offered the phase.
	giveDevCardCost(g.Players[0])

	if err := g.EndTurn(g.Players[0]); err != nil {
		t.Fatalf("end turn: %v", err)
	}
	if g.SpecialBuildPhase || g.CurrentPlayer != g.Players[1] {
		t.Fatalf("expected straight to player 1, got phase=%v current=%d", g.SpecialBuildPhase, g.CurrentPlayer.Order)
	}
}

func TestSpecialBuildPhaseWrapsAroundTable(t *testing.T) {
	g := buildBaseGameForPlayers(t, 6)
	startPlayPhase(g)
	g.CurrentPlayer = g.Players[4]
	giveDevCardCost(g.Players[1])

	if err := g.EndTurn(g.Players[4]); err != nil {
		t.Fatalf("end turn: %v", err)
	}
	if !g.SpecialBuildPhase || g.CurrentPlayer != g.Players[1] {
		t.Fatalf("expected special build for player 1, got phase=%v current=%d", g.SpecialBuildPhase, g.CurrentPlayer.Order)
	}
	if err := g.EndTurn(g.Players[1]); err != nil {
		t.Fatalf("pass: %v", err)
	}
	if g.SpecialBuildPhase || g.CurrentPlayer != g.Players[5] {
		t.Fatalf("expected normal turn for player 5, got phase=%v current=%d", g.SpecialBuildPhase, g.CurrentPlayer.Order)
	}
}

func TestBotUsesSpecialBuildPhaseWithoutTrading(t *testing.T) {
	g := buildBaseGameForPlayers(t, 5)
	startPlayPhase(g)
	bot := g.Players[1]
	bot.SetIsBot(true)
	bot.CurrentHand.UpdateResources(3, 0, 1, 1, 1)

	if err := g.EndTurn(g.Players[0]); err != nil {
		t.Fatalf("end turn: %v", err)
	}
	if !g.SpecialBuildPhase || g.CurrentPlayer != bot {
		t.Fatalf("expected special build for the bot, got phase=%v current=%d", g.SpecialBuildPhase, g.CurrentPlayer.Order)
	}

	for i := 0; i < 50 && g.ai.tickPlayer(bot); i++ {
		if len(g.CurrentOffers) > 0 {
			t.Fatal("bot must not offer trades during special build")
		}
	}
	if bot.CurrentHand.GetDevelopmentCardCount() != 1 {
		t.Fatalf("bot should have bought a development card, has %d", bot.CurrentHand.GetDevelopmentCardCount())
	}
}

func TestVictoryReachedInSpecialBuildCountsOnOwnTurn(t *testing.T) {
	g := buildBaseGameForPlayers(t, 5)
	startPlayPhase(g)
	p := g.Players[1]
	giveDevCardCost(p)

	if err := g.EndTurn(g.Players[0]); err != nil {
		t.Fatalf("end turn: %v", err)
	}
	if !g.SpecialBuildPhase || g.CurrentPlayer != p {
		t.Fatalf("expected special build for player 1")
	}

	// Player 1 reaches the target during the Special Build Phase.
	vp := p.CurrentHand.GetDevelopmentCardDeck(entities.DevelopmentCardVictoryPoint)
	vp.Quantity = int16(g.getScenarioVictoryTarget())
	g.CheckForVictory()
	if g.GameOver {
		t.Fatal("must not win during the special build phase")
	}

	if err := g.EndTurn(p); err != nil {
		t.Fatalf("pass: %v", err)
	}
	if g.CurrentPlayer != p || g.SpecialBuildPhase {
		t.Fatalf("expected player 1's own turn, got current=%d phase=%v", g.CurrentPlayer.Order, g.SpecialBuildPhase)
	}
	if !g.GameOver {
		t.Fatal("player 1 should win as their own turn begins")
	}
}
