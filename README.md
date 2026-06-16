# threejsTest

A modern Three.js game project powered by Vite.

This prototype is a two-lane 3D runner. Dodge low blocks by jumping, slide under overhead gates by crouching, switch lanes around long blockers, and survive as the speed ramps up.

It also includes a live key-shuffle challenge. Controls change throughout each run, old keys stop the world and clear your coins, and the final letter replaces `Space` as the last boss.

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
- When a key change is 3 seconds away, a centered `3-2-1` countdown appears.
- Key-change notices appear in the center first, then move into the top-right HUD.
- Pressing an old expired key stops the runner, stops the road, clears all coins, and plays a cartoon penalty animation.
- Press crouch while jumping to cancel the jump immediately and enter crouch.
- Use all 26 letters to clear the run. The final key change replaces `Space`.
- `P`: pause or resume
- `R`: restart after game over or clear

## Obstacles

- Low blocks must be jumped.
- Overhead gates must be crouched under.
- Long purple lane blockers must be dodged by moving left or right.
- Coins are fixed above jump obstacles and below crouch obstacles.

## Coins

- The game has no score value.
- Coins are the only collectible resource.
- Spend 5 coins to buy 1 life, up to the life cap.
- Press the left mouse button during play to buy a life without clicking the shop UI.

## Lives and Shop

- The run starts with 3 lives.
- Colliding with an obstacle removes 1 life instead of ending the run immediately.
- When lives reach 0, the run restarts automatically.

## Language

Use the in-game language dropdown to switch between English and Chinese.
