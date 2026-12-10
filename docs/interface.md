# Planet-focused interface

The canvas occupies the viewport, with a compact top currency HUD and a six-button bottom dock. The four global training buttons show only an icon, current level and next price. Hire and settlement buttons use the same presentation, with the current number of groups/settlements as their badge.

Short pointer activation buys one upgrade. Holding for 450 ms opens a tooltip with the description, current value, next value and price. Releasing a held pointer does not buy. The tooltip remains readable briefly after release. Moving the pointer more than 12 pixels or cancelling the pointer cancels the gesture. A new pointer press clears suppression from a previous hold, so the next intentional tap is not swallowed.

Unaffordable buttons stay focusable and use aria-disabled rather than native disabled, preserving access to information without allowing purchases. Keyboard focus opens the tooltip; Enter or Space uses the same guarded purchase action. Escape, focus loss and interactions outside the dock dismiss the tooltip. aria-describedby connects the visible tooltip to its button. There is no auto-buy on hold.

Viewport sizing uses dynamic viewport units and safe-area insets. Two-finger and wheel zoom remain on the canvas. No map-control buttons, pause, expedition list or route lines were added.

Verified in browser: hold shows 2–7 → 3–9 without changing level or spending; short activation upgrades to level 3; keyboard focus on critical chance shows 0% → 2%.
