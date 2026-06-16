# threejsTest

A modern Three.js game project powered by Vite.

This prototype is a two-lane 3D runner. Dodge low blocks by jumping, slide under overhead gates by crouching, switch lanes around long blockers, and survive as the speed ramps up.

It also includes a live key-shuffle challenge. Controls change throughout each run, old keys become penalties, and the final letter replaces `Space` as the last boss.

## Requirements

- Node.js 18+
- pnpm, npm, or yarn

## Development

```powershell
pnpm install
pnpm dev
```

Open the local URL printed by Vite.

## Scripts

- `pnpm dev` starts the hot-reload development server.
- `pnpm build` creates a production build in `dist`.
- `pnpm preview` previews the production build locally.

## Controls

- Watch the live controls in the top-right HUD.
- The opening controls are `A` left, `D` right, `Space` jump, and `S` crouch.
- Every 20-30 seconds, one movement key changes to a new unused letter.
- The same movement action will not be selected again until the other swappable actions have also changed.
- Key-change notices appear in the center first, then move into the top-right HUD.
- Pressing an old expired key costs 50 points.
- Use all 26 letters to clear the run. The final key change replaces `Space`.
- `P`: pause or resume
- `R`: restart after game over or clear

## Obstacles

- Low blocks must be jumped and award score when cleared in your lane.
- Overhead gates must be crouched under and award score when cleared in your lane.
- Long purple lane blockers must be dodged by moving left or right and do not award score.

## Scoring

- Collect road coins for score.
- Coins are also a spendable run currency.
- Clear jump and crouch obstacles in your current lane for score.
- Distance alone does not increase score.
- Dodging an obstacle by staying in another lane does not increase score.

## Lives and Shop

- The run starts with 3 lives.
- Colliding with an obstacle removes 1 life instead of ending the run immediately.
- When lives reach 0, the run restarts automatically.
- Spend 5 coins in the shop to buy 1 life, up to the life cap.
- Pressing an expired old key stops the runner briefly and plays a cartoon penalty animation.

## Language

Use the in-game language dropdown to switch between English and Chinese.
