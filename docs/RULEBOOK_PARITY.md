# Rulebook Parity Log

Tracks alignment between repository behavior and official rulebooks.

## Normative Rulebook Inputs

- Base: `docs/rulebooks/Rulebook-Base.pdf` (text: `docs/rulebooks/text/Rulebook-Base.txt`)
- Cities and Knights: `docs/rulebooks/Rulebook-Cities&Knights.pdf` (text: `docs/rulebooks/text/Rulebook-CitiesAndKnights.txt`)
- Seafarers: `docs/rulebooks/Rulebook_Seafarers.pdf` (text: `docs/rulebooks/text/Rulebook-Seafarers.txt`)

## How To Use This File

- Add entries when gameplay behavior is implemented, changed, or intentionally left different from rulebooks.
- Keep entries concise and test-linked.
- If a difference is temporary, include a follow-up action.

Entry format:

- `Area`: rule/system name
- `Mode`: Base / Cities and Knights / Seafarers
- `Rulebook`: short reference (chapter/page/section if available)
- `Repo status`: aligned / partial / intentional deviation / unknown
- `Notes`: short implementation note
- `Evidence`: code path and/or tests
- `Next action`: optional follow-up

## House Features

- `Area`: Trading with "?" cards
- `Mode`: Base / Cities and Knights / Seafarers
- `Rulebook`: Base rules, Trade (domestic trade)
- `Repo status`: intentional deviation (addition)
- `Notes`: offers may name "?" cards on one side; they cannot be accepted directly and are answered with counter-offers of real cards. Completed trades always move real cards only, so the rulebook trade itself is unchanged.
- `Evidence`: `game/actions.go`, `game/trade_wildcard_test.go`

## Current Snapshot (Initial)

### Seafarers

- Area: Largest Army award
- Mode: Seafarers
- Rulebook: Base special awards retained in Seafarers; Knight cards still contribute to Largest Army
- Repo status: aligned
- Notes: Seafarers now awards Largest Army from played Knight development cards and surfaces the count in player state/UI.
- Evidence: `game/state.go`, `game/state_largest_army_test.go`, `ui/src/state.ts`, `docs/rulebooks/text/Rulebook-Base.txt`
- Next action: none

- Area: Ship movement timing
- Mode: Seafarers
- Rulebook: Seafarers ship movement timing section
- Repo status: aligned
- Notes: Ship movement is allowed once per turn and only before rolling dice.
- Evidence: `game/actions.go` (`MoveShip`, `MoveShipInteractive`), `game/seafarers_smoke_test.go`
- Next action: none

- Area: Scenario coverage (official scenarios)
- Mode: Seafarers
- Rulebook: Seafarers scenarios catalog
- Repo status: partial
- Notes: Scenarios 1-4 have built-in playable maps; scenarios 5-8 and New World are placeholders/metadata-only.
- Evidence: `maps/main.go`, `maps/seafarers_scenarios.go`, `docs/SEAFARERS_PARITY_CHECKLIST.md`
- Next action: continue parity delivery for missing scenarios.

- Area: Pirate blocking for setup ship placement
- Mode: Seafarers
- Rulebook: Seafarers pirate blocking on sea routes
- Repo status: aligned
- Notes: During initial road/ship placement, edges adjacent to the pirate are excluded from ship-eligible setup choices.
- Evidence: `game/init_phase.go` (`getInitEdgeChoices`), `game/init_phase_edge_choices_test.go` (`TestInitEdgeChoicesExcludeShipOnPirateBlockedEdge`)
- Next action: none

- Area: Heading for New Shores scenario parity
- Mode: Seafarers
- Rulebook: Seafarers scenario 1 (`Heading for New Shores`)
- Repo status: intentional deviation
- Notes: Scenario uses the official map/setup/bonus rules, but victory points are a host-editable setting. The lobby defaults to 14 VP for this map, yet players can change that target before the game starts.
- Evidence: `maps/main.go`, `game/scenario_heading_for_new_shores.go`, `game/seafarers_heading_for_new_shores_test.go`, `docs/rulebooks/text/Rulebook-Seafarers.txt`
- Next action: verify full official map/layout parity.

- Area: Four Islands scenario parity
- Mode: Seafarers
- Rulebook: Seafarers scenario 2 (`The Four Islands`)
- Repo status: intentional deviation
- Notes: Scenario uses the official map/setup/bonus rules, but victory points are a host-editable setting. The lobby defaults to 13 VP for this map, yet players can change that target before the game starts.
- Evidence: `maps/seafarers_scenarios.go`, `game/scenario_four_islands.go`, `game/seafarers_four_islands_test.go`, `docs/rulebooks/text/Rulebook-Seafarers.txt`
- Next action: verify full official map/layout parity.

- Area: Fog Islands scenario parity
- Mode: Seafarers
- Rulebook: Seafarers scenario 3 (`The Fog Islands`)
- Repo status: partial
- Notes: Discovery now uses runtime tile and number stacks so land discoveries gain a number disc plus reward, while sea discoveries gain neither. Map/layout parity remains first-pass.
- Evidence: `maps/seafarers_scenarios.go`, `game/scenario_fog_islands.go`, `game/actions.go` (`RevealFogAdjacentToEdge`), `game/seafarers_fog_islands_test.go`, `game/seafarers_smoke_test.go`, `docs/rulebooks/text/Rulebook-Seafarers.txt`
- Next action: verify official map/layout parity and expand scenario acceptance coverage.

- Area: Through the Desert scenario parity
- Mode: Seafarers
- Rulebook: Seafarers scenario 4 (`Through the Desert`)
- Repo status: intentional deviation
- Notes: Scenario uses the official map/setup/bonus rules, but victory points are a host-editable setting. The lobby defaults to 14 VP for this map, yet players can change that target before the game starts.
- Evidence: `maps/seafarers_scenarios.go`, `game/scenario_through_desert.go`, `game/seafarers_four_islands_test.go`, `game/scenario_through_desert_test.go`, `docs/rulebooks/text/Rulebook-Seafarers.txt`
- Next action: verify full official map/layout parity.

### Base

- Area: Full parity audit coverage
- Mode: Base
- Rulebook: Base rulebook
- Repo status: unknown
- Notes: No complete chapter-by-chapter parity log has been recorded yet.
- Evidence: N/A
- Next action: run structured Base parity audit and populate entries.

- Area: 5-6 player extension (board, bank, development deck)
- Mode: Base
- Rulebook: Catan 5-6 Player Extension (not in `docs/rulebooks/`)
- Repo status: partial
- Notes: 30-hex board, 11 harbors, 24-card resource supply and 34-card development deck are used for 5+ players. Harbor positions are spaced evenly around the coast rather than copied from the printed frame, and harbor types are shuffled across those positions. Seafarers and Cities and Knights 5-6 player boards are not implemented; their scenario maps are unchanged for 5-6 players.
- Evidence: `maps/main.go`, `entities/card.go`, `game/five_six_player_test.go`
- Next action: add 5-6 player maps for Seafarers and Cities and Knights.

- Area: Table mode (projector board, `/table`)
- Mode: Base, 3-6 players, in-person
- Rulebook: Base rulebook and 5-6 Player Extension
- Repo status: partial (by design)
- Notes: Board setup deviates from the rulebook's fixed spiral of lettered tokens: tokens are shuffled and re-dealt until no 6/8 touch. Harbors are evenly spaced, not copied from the printed frame. Production does not apply the bank-shortage rule because the bank is physical. Building costs, the distance rule, starting resources, trading, development cards, awards and the Special Build Phase are left to the players.
- Evidence: `ui/src/table/model.ts`, `ui/src/table/model.test.ts`
- Next action: optional fixed "beginner" layout; possible camera tracking of physical pieces (later phase).

### Cities and Knights

- Area: Full parity audit coverage
- Mode: Cities and Knights
- Rulebook: Cities and Knights rulebook
- Repo status: unknown
- Notes: No complete chapter-by-chapter parity log has been recorded yet.
- Evidence: N/A
- Next action: run structured Cities and Knights parity audit and populate entries.
