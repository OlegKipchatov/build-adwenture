# Economy revision 7

## Combat

All four training tracks apply to all existing and future groups. Levels begin at 1.
- Damage is rolled uniformly as an integer in [L, 2L + 3], multiplied by the established milestone bonus (2× at 25, 50, 100, 200, 300, 400 and 500).
- At level 1, damage is 1–5, interval is 2.00 seconds, critical chance is 0%.
- Each attack upgrade subtracts 0.02 seconds from the interval; minimum 0.10 seconds at level 96.
- Each critical upgrade adds 2 percentage points; maximum 100% at level 51. A critical hit doubles the rolled damage.
- Every attack interval is fully occupied by animation: 70% wind-up and 30% forward swing. There is no idle gap after arrival or between attacks. Recovery is used only for the final killing blow. The first contact occurs after a full attack interval, not immediately on arrival. Health is deducted at contact; the wind-up and pre-contact swing deal no damage. Wind-up/swing/recovery durations scale down for faster attack intervals.
- Movement gains 2% of its base per level, capped at 10×.
- Every monster skin in a given world has identical maximum HP: 6 × 4 ^ (world − 1). Random damage and critical hits may produce different hit counts. Caves and cave-floor difficulty are removed.

## Prices and income

Training prices: ceil(base × 1.07 ^ purchased levels × (1 − discount)), at least 1 coin. Bases: damage 5, attack 8, critical 10, movement 5. Hire and settlement prices start at 15 and 25, scaling by 1.07 per existing purchase. Prices round up to whole coins, so small discounts sometimes become visible only on higher prices.

This retains the AdVenture Capitalist geometric-price/linear-output/milestone model described by Anthony Pecorella: https://www.sirpinski.com/the-math-of-idle-games-part-i/. Combat ranges, base prices, caps and world rewards are adaptations for this game.

New runs start at zero gold with one free group. Base first-world reward: one coin per monster camp. Gold stays in the group’s carried bag after victory. The group completes its sword recovery, returns to the nearest settlement, and only then adds the carried value to gold and earned totals. After depositing, it chooses the nearest free monster from that settlement. No new target can be assigned while returning. World income multiplies by 10 per world; the gold legacy perk adds 20% per level. Fractional bonus coins are retained. Entering a new world grants no free coins.

## Prestige

First world: one crown per completed whole percentage point. At full completion, add 50 bonus crowns; total 150. Second world: 10 crowns per percentage point plus 500 completion crowns, total 1500 for that world. Previous-world rewards remain credited until prestige, so finishing the second world gives 1650 crowns in total. Later-world crown rates multiply by 10 per world.

Perk prices: ceil(base × 1.6 ^ purchased levels). Base crown costs:
- Starting damage level: 10, +1 starting damage level per purchase.
- Starting groups: 25, +1 starting group per purchase.
- Gold: 15, +20% base rewards per purchase.
- Training discount: 20, first purchase 10%, then +1 percentage point per purchase, maximum 80% (71 purchased levels).

Gold and discount perks affect the current run immediately. Starting-level and starting-group perks apply on the next prestige. Prestige resets gold, maps, settlements, groups and training, preserving crown balance and purchased perks.

## World sizes

World 1: 180 monster camps. World 2: 1800 camps. Each subsequent world doubles the number of targets. World travel distance grows with the square root of the size factor. There are no caves or dungeon floors. Larger worlds allow a higher gesture zoom limit and draw smaller icons at overview scale.

## Migration and validation

Versions 2–6 migrate to 7 while preserving balances, purchased levels, crown perks, settlements, cleared monsters and valid monster reservations. Cave nodes are removed. Former outbound/idle groups return to their nearest settlement before starting another expedition; reservations are released. Existing carried loot remains in its bag until delivery, with no migration-time credit. Active enemy HP is rescaled to retain the same damage fraction. Missing legacy discount levels default to zero. Missing monster targets are added when necessary. New groups spawn at the most recently founded settlement. Completed former worlds remain credited by world index.

Run: node tests/simulation.mjs; node tests/balance.mjs. The second test is a purchasing-policy pacing probe, not a prediction of human behavior. The purchasing-policy probe takes about 54 minutes for the first world without building additional settlements; more bases can reduce return trips.
