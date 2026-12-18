# Game Rules Spec

This is the canonical gameplay behavior spec for this repository.

If this file conflicts with implementation, code is authoritative short-term, and this file must be updated in the same change.

## Scope and Intent

- Defines expected gameplay behavior for all supported modes.
- Documents what is implemented vs partial/placeholder.
- Gives agents a single source of truth for gameplay-related documentation updates.

## Normative Rulebook Sources

The project should align with these rulebooks unless an intentional deviation is documented:

- Base: `docs/rulebooks/Rulebook-Base.pdf` (text: `docs/rulebooks/text/Rulebook-Base.txt`)
- Cities and Knights: `docs/rulebooks/Rulebook-Cities&Knights.pdf` (text: `docs/rulebooks/text/Rulebook-CitiesAndKnights.txt`)
- Seafarers: `docs/rulebooks/Rulebook_Seafarers.pdf` (text: `docs/rulebooks/text/Rulebook-Seafarers.txt`)

Policy:

- Rulebooks are the normative behavior source.
- If implementation intentionally differs, document it in `docs/RULEBOOK_PARITY.md` with rationale.
- Keep this file (`GAME_RULES_SPEC.md`) synchronized to implemented behavior while parity work is in progress.

## Canonical Game Modes

- `Mode = 1`: `Base` ("Base Game" in UI)
- `Mode = 2`: `Cities and Knights`
- `Mode = 3`: `Seafarers`

Source: `entities/game_mode.go`, `ui/src/lobby.ts`.

## Cross-Mode Core Rules

- Game settings include: mode, map name, victory points target, max players, speed, special build, creative mode, advanced options.
- Built-in scenario maps may prefill `VictoryPoints` to the official scenario target in the lobby UI, but the setting remains host-editable and runtime victory evaluation follows the current `settings.VictoryPoints`.
- Map resolution order:
  1. DB map by name
  2. built-in map by name
  3. fallback to `Base`
- Core victory bonuses:
  - `Longest Road`: +2 VP (roads; Seafarers extends to roads+ships as trade route behavior)
  - `Largest Army`: +2 VP (tracked in Base and Seafarers via played Knight development cards)
- Player colours: each player picks a colour in the lobby from six options (red, blue, orange, green, purple, cyan; `entities.PlayerColors`). Colours are unique per lobby; new players and bots get the first free one. The chosen colour is applied at game start and journalled (`JSetColor`).
- End of game: every player sees the standings, awards, per-player match stats and a dice histogram. Rematch opens a new lobby with the same settings, seat count and bots; New game returns to the lobby list.
- Timer is server-authoritative and snapshot-based (`StateSeq`, `TimerPhaseId`, `TimerEndsAtMs`, `ServerNowMs`).
- Active (non-spectator) players can toggle a manual pause/resume state; while paused, turn timer progression is frozen.

Primary references: `game/state.go`, `maps/main.go`, `docs/ARCHITECTURE.md`.

## Base Mode (`Mode = 1`)

Status: Implemented.

- Standard base-economy/resource gameplay.
- Largest Army in this mode is tied to used Knight development cards.
- UI and lobby label this mode as `Base Game`.
- All player-facing text uses the official Catan terms: Settlement, City, Road, Ship, Development Card, Knight, Largest Army, Longest Road, Victory Point, Road Building, Year of Plenty, Monopoly, and for Cities & Knights: knights (recruit, promote, activate), City Wall, City Improvements (Trade, Politics, Science), Metropolis and Progress Cards.

Primary references: `entities/game_mode.go`, `game/state.go`, `ui/src/lobby.ts`.

### Trading with "?" cards (house feature)

Status: Implemented (all modes). Not part of the official rules.

- A player trade can hold "?" cards on one side: `TradeOfferDetails.Give[0]` or `Ask[0]` (`entities.TradeWildcardSlot`) counts them. It means "you name the cards here".
- At least one real card must be in the trade, and "?" cannot be on both sides. The bank refuses "?", and an `auto` trade with "?" always goes to players.
- An offer with "?" cannot be accepted or completed (`AcceptOffer`, `CloseOffer`). Other players answer it with a normal counter-offer of real cards, which the current player can then complete as usual.
- Bots answer the current player's "?" offer with a counter-offer: they put in their most plentiful resource when asked to give, or ask for their scarcest resource when offered "?", and only send it if they would accept that trade.

Primary references: `game/actions.go` (`CreateOffer`, `AcceptOffer`, `CloseOffer`), `game/ai.go` (`fillWildcardOffer`), `game/trade_wildcard_test.go`.



### 5-6 players (extension rules)

Status: Implemented for Base. Applies when a game starts with 5 or more players (`entities.IsLargeGame`).

- Board: if the selected map is `Base`, the game switches to `Base 5-6 Players` at start. This 30-hex board has rows of 3-4-5-6-5-4-3: 6 forest, 6 pasture, 6 fields, 5 hills, 5 mountains, 2 deserts, 28 number tokens, and 11 harbors (5 generic 3:1, 2 wool 2:1, one 2:1 each for wood, brick, wheat, ore). Other maps are left as chosen. Hosts can also pick `Base 5-6 Players` directly for any player count.
- Bank: 24 of each resource (all modes) and a 34-card development deck (20 Knight, 5 VP, 3 Road Building, 3 Year of Plenty, 3 Monopoly) in Base/Seafarers.
- Special Build Phase: lobby turns `SpecialBuild` on when max players is above 4 (already implemented).
- Lobby: the Max Players stepper (2-6) sits on the main settings screen, not under Extra Options. Solo games fill every seat up to Max Players with bots. Players can also join under their own name (3-19 letters/numbers) instead of one of the four preset profiles, so up to 6 people can play.
- In game, the player panel stack and the board zoom shrink to fit the screen when there are 5-6 players.

Primary references: `maps/main.go`, `entities/card.go`, `entities/bank.go`, `game/game.go`, `game/five_six_player_test.go`.

## Cities and Knights (`Mode = 2`)

Status: Implemented in current runtime.

Expected behavior in this repo:

- Adds city improvements (`paper`, `cloth`, `coin`) and progress-card flow.
- Adds knight systems (build/activate/move/robber interactions).
- Adds barbarian/event-die systems and merchant/wall related gameplay elements.
- Development/progress card handling differs from Base (separate progress stacks and counts).

Primary references:
- `game/state.go`
- `game/dice.go`
- `game/barbarian.go`
- `ui/src/buttons.ts`
- `ui/src/resourceBank.ts`

## Seafarers (`Mode = 3`)

Status: Core mechanics implemented; scenario parity is mixed (see below).

### Implemented core mechanics

- Ships:
  - buildable type `BTShip`
  - cost `1 wood + 1 wool`
  - build only on water edges
  - must connect to own coastal settlement/city or own ship chain
- Roads:
  - allowed on land/coastal edges
  - rejected on pure sea edges
  - roads and ships cannot share one edge
- Ship movement:
  - exactly one move per turn
  - only before rolling dice
  - ships built that turn cannot be moved
- Robber + Pirate dual-token behavior:
  - robber remains for land
  - pirate applies on sea
  - on `7`/Knight, player chooses valid land/sea target
  - pirate blocks adjacent ship edge usage and can steal from ship-adjacent players
  - during setup edge placement, pirate-blocked edges are not offered as ship options
- Longest trade route behavior:
  - computed across roads + ships
  - road/ship transition requires own settlement/city at transition vertex
  - enemy settlement/city blocks continuation through that vertex
- Largest Army behavior:
  - tracked from used Knight development cards, same threshold/transfer rules as Base
  - visible in player state/UI like Base mode

Primary references:
- `game/actions.go`
- `game/state.go`
- `game/dice.go`
- `game/seafarers_smoke_test.go`
- `docs/SEAFARERS_MVP.md`

### Seafarers scenarios

Currently playable built-in scenarios:

- `Seafarers - Heading for New Shores` (14 VP target, first-pass)
- `Seafarers - The Four Islands` (13 VP target, first-pass)
- `Seafarers - The Fog Islands` (12 VP target, first-pass map; stack-based discovery implemented)
- `Seafarers - Through the Desert` (14 VP target, first-pass)

Implemented scenario-specific rules:

- `Heading for New Shores`
  - initial settlements with paired road/ship placement are restricted to the main island
  - each player gains `+2 VP` for their first settlement on each small island
- `The Four Islands`
  - each player's initial settlement island(s) define that player's home islands
  - each player gains `+2 VP` for their first settlement on each unexplored island
- `The Fog Islands`
  - fog discoveries are resolved from runtime tile and number stacks
  - land discoveries receive a number disc and one immediate resource of the discovered hex type
  - sea discoveries receive no number disc and no immediate resource
- `Through the Desert`
  - initial settlements with paired road/ship placement are restricted to the main island
  - each player gains `+2 VP` for their first settlement in each unexplored region

Catalog-only placeholder scenarios (metadata wired; full rules not implemented):

- `Seafarers - The Forgotten Tribe`
- `Seafarers - Cloth for Catan`
- `Seafarers - The Pirate Islands`
- `Seafarers - The Wonders of Catan`
- `Seafarers - New World Variant`

Primary references:
- `maps/main.go`
- `maps/seafarers_scenarios.go`
- `docs/SEAFARERS_PARITY_CHECKLIST.md`

## Table Mode (`/table`, projector board)

Table mode is a separate, client-only page for in-person games. Players keep physical cards and pieces; the software only draws the board and tracks rolls. It does not use the game server, modes or maps above.

- Setup: 3-6 players in turn order, each with a physical piece colour (red, blue, white, orange, green, brown). 3-4 players get the standard board (19 hexes, 9 harbors); 5-6 players get the 5-6 player board (30 hexes, 2 deserts, 28 number tokens, 11 harbors). The size can be overridden.
- Board: terrain and number tokens are shuffled; tokens are re-dealt until no 6 and 8 are adjacent. Harbors are spaced evenly around the coast with shuffled types. "Reshuffle board" deals a new board until the first roll. The robber starts on a desert.
- Rolls: Space rolls two software dice. A real roll is entered by typing the total and pressing Enter, or with the 2-12 buttons. Each roll is credited to the next player in turn order and the pointer advances; arrow keys move the pointer. Ctrl+Z undoes the last roll.
- Highlight: hexes with the rolled number glow; other hexes dim for 12 seconds. A hex under the robber shows "BLOCKED" and produces nothing.
- 7: nothing is produced; the screen reminds players that anyone with more than 7 cards discards half, and the next hex click moves the robber. The robber can also be moved at any time in Robber mode (R).
- Pieces (optional): in Pieces mode (P) a corner click places the selected player's settlement, a second click upgrades it to a city, a third removes it. With pieces tracked, each roll lists what every player receives (1 per settlement, 2 per city).
- Log (L): every roll and what it produced, plus per-player totals received and spent. Settlements and cities placed after the first roll are logged as spending; roads and development cards are logged with buttons in the log panel. Placements before the first roll are the free starting setup.
- Not enforced (players handle it at the table): building costs and hand sizes, distance rule, bank shortages, starting resources, trading, development cards, Longest Road / Largest Army, victory points, and the 5-6 player Special Build Phase.
- Display: the controls hide after 3 seconds without mouse movement, so the projector shows only the map, dice and roll result. "Projector window" opens `/table?view=projector`, a map-only window for a second screen that mirrors the main window. `[`/`]` resize the board, O rotates it 90 degrees, H hides the dice and roll overlays, F toggles full screen; these view settings are saved per window.
- Low-power devices: the board is plain SVG with no blur filters, the highlight pulse stops after a few cycles, and the board does not re-render while the dice animate, so it runs on a Raspberry Pi 4 browser. The projector window only mirrors windows in the same browser on the same device, so on a Pi run the main page there with a keyboard or mouse. The Pi can run it with no PC from the offline file; see `docs/TABLE_MODE_PI.md`.

Primary references:
- `ui/pages/table.tsx`, `ui/components/table/TableApp.tsx`
- `ui/src/table/model.ts` (pure rules: board generation, production, log)
- `ui/src/table/model.test.ts`

## Timer and Speed Expectations

- Canonical speed keys include: `15s`, `30s`, `60s`, `120s`, `200m` (plus legacy compatibility aliases).
- Timer display logic is based on server timestamps and phase ids, not client-local free-running only.

Primary references:
- `entities/game_mode.go`
- `docs/CATAN_TIMERS_LOG.md`
- `docs/ARCHITECTURE.md`

## Rule Change Workflow (Agents)

When gameplay behavior changes:

1. Check the relevant rulebook section and confirm intended behavior.
2. Update this file (`docs/GAME_RULES_SPEC.md`).
3. Update `docs/RULEBOOK_PARITY.md` when behavior is added, aligned, or intentionally deviates.
4. Update mode-specific docs as needed:
   - `docs/SEAFARERS_MVP.md`
   - `docs/SEAFARERS_PARITY_CHECKLIST.md`
   - `docs/ARCHITECTURE.md` (if protocol/runtime ownership changed)
5. Add/adjust tests that prove the changed behavior.
6. Mention `Docs Updated` in the final task summary.
