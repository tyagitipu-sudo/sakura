package game

import (
	"sakura/entities"
	"testing"
)

func newWildcardTradeGame(t *testing.T) *Game {
	t.Helper()
	players, err := entities.GetNewPlayers(entities.Base, 3)
	if err != nil {
		t.Fatalf("GetNewPlayers failed: %v", err)
	}
	bank, err := entities.GetNewBank(entities.Base)
	if err != nil {
		t.Fatalf("GetNewBank failed: %v", err)
	}
	g := &Game{
		Store:              &noopStore{},
		Mode:               entities.Base,
		Players:            players,
		CurrentPlayer:      players[0],
		Bank:               bank,
		DiceState:          1,
		ExtraVictoryPoints: &entities.ExtraVictoryPoints{},
		CurrentOffers:      make([]*entities.TradeOffer, 0),
	}
	g.j.g = g
	players[0].CurrentHand.UpdateCards(entities.CardTypeWood, 2)
	players[1].CurrentHand.UpdateCards(entities.CardTypeOre, 2)
	return g
}

func TestWildcardOfferNeedsCounterOffer(t *testing.T) {
	g := newWildcardTradeGame(t)
	p0, p1 := g.Players[0], g.Players[1]

	open := &entities.TradeOfferDetails{}
	open.Give[entities.CardTypeWood] = 1
	open.Ask[entities.TradeWildcardSlot] = 1
	offer, err := g.CreateOffer(p0, open, "auto")
	if err != nil {
		t.Fatalf("open offer with ? should be allowed: %v", err)
	}

	if err := g.AcceptOffer(offer.Id, p1); err == nil {
		t.Fatal("an offer with ? cards must not be acceptable as it is")
	}

	// Player 1 answers with a counter-offer, from their own point of view.
	counter := &entities.TradeOfferDetails{}
	counter.Give[entities.CardTypeOre] = 1
	counter.Ask[entities.CardTypeWood] = 1
	co, err := g.CreateOffer(p1, counter, "player")
	if err != nil {
		t.Fatalf("counter-offer failed: %v", err)
	}

	if err := g.CloseOffer(co.Id, p0, p1.Order); err != nil {
		t.Fatalf("closing the counter-offer failed: %v", err)
	}
	if q := p0.CurrentHand.GetCardDeck(entities.CardTypeOre).Quantity; q != 1 {
		t.Fatalf("expected current player to receive 1 ore, has %d", q)
	}
	if q := p1.CurrentHand.GetCardDeck(entities.CardTypeWood).Quantity; q != 1 {
		t.Fatalf("expected player 1 to receive 1 wood, has %d", q)
	}
}

func TestWildcardOfferValidation(t *testing.T) {
	g := newWildcardTradeGame(t)
	p0 := g.Players[0]

	both := &entities.TradeOfferDetails{}
	both.Give[entities.TradeWildcardSlot] = 1
	both.Ask[entities.TradeWildcardSlot] = 1
	if _, err := g.CreateOffer(p0, both, "auto"); err == nil {
		t.Fatal("? cards on both sides should be refused")
	}

	bank := &entities.TradeOfferDetails{}
	bank.Give[entities.CardTypeWood] = 2
	bank.Ask[entities.TradeWildcardSlot] = 1
	if _, err := g.CreateOffer(p0, bank, "bank"); err == nil {
		t.Fatal("the bank should refuse ? cards")
	}

	askOnly := &entities.TradeOfferDetails{}
	askOnly.Give[entities.TradeWildcardSlot] = 1
	askOnly.Ask[entities.CardTypeOre] = 1
	if _, err := g.CreateOffer(p0, askOnly, "auto"); err != nil {
		t.Fatalf("asking for ore and offering ? should be allowed: %v", err)
	}
}
