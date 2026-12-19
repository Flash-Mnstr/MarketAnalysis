# CLAUDE.md

## Project
Local PoE2 currency-exchange dashboard (`python3 -m marketanalysis`). Stdlib only, with no third-party
dependencies: the user runs it on a Steam Deck, where installing packages is awkward.

## Rules
- Work only inside this repository.
- Read-only advisory tool: never add anything that reads game memory, sends input to the game client,
  or automates trades (GGG terms of use).
- Be polite to data sources: keep the 1 request/second/host throttle, gzip, a descriptive User-Agent,
  and don't poll poe.ninja more often than every few minutes (its data refreshes about hourly).
- Never request the current, unfinished hour from the GGG exchange endpoint; its 404 is CDN-cached.
- Commit to feature branches, not `main`, unless the user says otherwise.

## Data notes
- GGG ratios are `{item: qty}`; ratio = qty(market_pair[0]) / qty(market_pair[1]). We store pairs sorted
  (a < b) with rates as "a per b".
- `volume_traded` per side gives the hour's exact average rate (vol_a / vol_b).
- lowest/highest ratio are single extreme fills; one side is often a fat-finger trade. Use the nearer side.
- Hubs: Divine `CurrencyModValues`, Exalted `CurrencyAddModToRare`, Chaos `CurrencyRerollRare`.
