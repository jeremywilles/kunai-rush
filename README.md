# Kunai Rush

A fast, bloodless neon shooter for tweens. Break into Grim Corp, fight its staff and the monsters it captured or built, and shut the lab down. Runs in the browser with Three.js. All models and sounds are made in code, so there are no asset files.

## Play

    npm install
    npm run dev

Open http://localhost:5188. Press any button on a controller and the game picks it up. Progress saves in the browser.

| Action | Keyboard | Controller (Xbox names) |
|---|---|---|
| Move, look | WASD, mouse | Sticks |
| Shoot, aim | Left click, right click | RT, LT |
| Jump (twice for double), dash | Space, Shift | A, B |
| Melee combo, throw kunai | F, Q | RB, LB |
| Grenade, change type, medkit | G, T, H | D-pad up, left, down |
| Pick up or buy, reload | E, R | X |
| Swap weapon, 1st/3rd person | 1 2 3 or wheel, V | Y, R3 |

## Where things are

- `src/data/` holds every tuning number: guns, enemies, levels, drop rates, prices, difficulty.
- `src/game/` is the game itself. `world.ts` runs a level, `levelgen.ts` shuffles rooms, `enemy.ts` and `boss.ts` hold the AI. It never reads the screen or devices: input arrives as `Actions`, output leaves as events.
- `src/core/` has input, sound, physics and the seeded RNG. `src/ui/` has the HUD and menus.

## Check

    npm test           # rules, 1,900+ generated layouts, and a bot that plays every level
    npm run build      # type-check and production build into dist/

- `SEED=7 npm test` replays the bot on different layouts.
- Balance table: `REPORT=out.txt SEED=1 npx vitest run --config tests/balance.config.ts`. The bot can die in this one.
- Menus and controller flow, in the browser console with `npm run dev` running: `await (await import('/tests/browser-flow.js')).run()`
