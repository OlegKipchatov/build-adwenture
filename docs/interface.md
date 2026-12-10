# Planet-focused interface

The canvas occupies the viewport, with a compact top currency HUD and a six-button bottom dock. The four global training buttons show only an icon, current level and next price. Hire and settlement buttons use the same presentation, with the current number of groups/settlements as their badge.

Short pointer activation buys one upgrade. Holding for 450 ms opens a tooltip with the description, current value, next value and price. Releasing a held pointer does not buy. The tooltip remains readable briefly after release. Moving the pointer more than 12 pixels or cancelling the pointer cancels the gesture. A new pointer press clears suppression from a previous hold, so the next intentional tap is not swallowed.

Unaffordable buttons stay focusable and use aria-disabled rather than native disabled, preserving access to information without allowing purchases. Keyboard focus opens the tooltip; Enter or Space uses the same guarded purchase action. Escape, focus loss and interactions outside the dock dismiss the tooltip. aria-describedby connects the visible tooltip to its button. There is no auto-buy on hold.

Viewport sizing uses dynamic viewport units and safe-area insets. Two-finger and wheel zoom remain on the canvas. No map-control buttons, pause, expedition list or route lines were added.

Verified in browser: hold shows 2–7 → 3–9 without changing level or spending; short activation upgrades to level 3; keyboard focus on critical chance shows 0% → 2%.

## Combat and travel animation

Travel gait advances with actual distance travelled; hero legs and arms alternate, the body bobs, and the flag sways. The projected travel heading controls facing, including after rotating the globe. Combat characters and their blades are larger than the travel pose so the motion is legible on the planet.

Each attack begins its wind-up immediately on arrival. The full interval is 70% wind-up and 30% forward swing, with no idle or recovery gap between surviving-enemy attacks. Contact occurs at the end of the swing and immediately begins the next wind-up. A short recovery is used only after a killing blow, before returning with loot. The renderer reads the same attack pose as the simulation timing. Damage, recoil, hit flashes and death effects occur at contact, not at the start of the wind-up. The final sword recovery finishes before the winning group starts its return trip.

A successful group carries a visible tied sack to the nearest settlement. The coin counter and deposit particle update only on arrival; the sack then disappears. Its next target is the nearest unreserved monster measured from that settlement. Founding a nearer base can shorten a return trip. New groups spawn at the most recently founded base.

Selecting a monster shows current and maximum HP. All six skins use the same maximum HP within a world. There are no caves or dungeon-floor labels.

Browser verification: the objective count increased while the coin counter stayed at 284 and the group carried a visible bag. The counter increased to 285 after arrival at the base. Tests verify wind-up and swing without damage, contact damage, delayed gold, one deposit event, closest-base delivery and next-target selection from the base.

Continuous-cycle verification covers attack levels 1, 2, 50 and 96: immediately after arrival the pose is wind-up; every sample during the interval is wind-up or swing; exactly one hit occurs at interval completion; the next pose is wind-up with no recovery. Buying attack speed rescales the current timer to preserve the same cycle progress.
