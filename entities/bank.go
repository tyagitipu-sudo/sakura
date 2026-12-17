package entities

type (
	Bank struct {
		Hand                  *Hand
		DevelopmentCardOrder  map[CardType][]DevelopmentCardType
		DevelopmentCardCursor int
	}
)

func GetNewBank(gameMode GameMode) (*Bank, error) {
	return GetNewBankForPlayers(gameMode, 0)
}

// GetNewBankForPlayers creates the bank sized for the number of players.
// Games with 5 or more players get the 5-6 player extension's larger
// resource supply and (in Base/Seafarers) development deck.
func GetNewBankForPlayers(gameMode GameMode, numPlayers uint16) (*Bank, error) {
	bank := &Bank{DevelopmentCardCursor: 0}

	// Create bank
	hand, err := GetNewHandForPlayers(gameMode, true, numPlayers)
	if err != nil {
		return nil, err
	}
	bank.Hand = hand

	bank.DevelopmentCardOrder = make(map[CardType][]DevelopmentCardType)

	// Create development card order
	if gameMode == Base || gameMode == Seafarers {
		bank.DevelopmentCardOrder[0] = GenerateDevelopmentCardOrderForPlayers(numPlayers)
	} else if gameMode == CitiesAndKnights {
		bank.DevelopmentCardOrder[CardTypePaper] = GenerateProgessCardOrder(CardTypePaper)
		bank.DevelopmentCardOrder[CardTypeCloth] = GenerateProgessCardOrder(CardTypeCloth)
		bank.DevelopmentCardOrder[CardTypeCoin] = GenerateProgessCardOrder(CardTypeCoin)
	}

	return bank, nil
}
