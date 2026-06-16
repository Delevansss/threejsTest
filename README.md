# threejsTest

A modern Three.js game project powered by Vite.

This prototype is a three-lane 3D runner. Dodge low blocks by jumping, slide under overhead gates by crouching, and survive as the speed ramps up.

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
- Pressing an old expired key costs 50 points.
- Use all 26 letters to clear the run. The final key change replaces `Space`.
- `P`: pause or resume
- `R`: restart after game over or clear
