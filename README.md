# Wreckline

An arcade wrecking game in the browser, on Three.js, Rapier and TypeScript. You drive a spiked car through a cel-shaded, comic-book town against the clock. Everything you knock over scores points and buys back a little time. Chain wrecks for a multiplier, launch off ramps for air bonuses, and keep going until the clock hits zero.

Open source under the MIT licence. Everything in this repository is made for the game: the town, the car and the props are built in code, and the textures are drawn on canvases at load.

![The plaza](docs/plaza.jpg)

![Smashing a parked car on the avenue](docs/smash.jpg)

![The park](docs/park.jpg)

![The start screen](docs/start.jpg)

![Time's up](docs/times-up.jpg)

## Run it

You need Node 22.18 or later.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5191.

## Controls

| Key | Action |
|---|---|
| W or ↑ | Drive |
| S or ↓ | Brake, then reverse |
| A D or ← → | Steer |
| Space | Handbrake (slides the rear) |
| Shift | Nitro: fills while you drift, burns for a burst of speed |
| R | Flip the car back over |
| Enter | Start, or start again |
| M | Sound on or off |

A gamepad works too: triggers drive and brake, the left stick steers, X is the handbrake and A or Start begins a round.

## How a round works

- The clock starts at 60 seconds after a 3, 2, 1 countdown.
- Every prop you knock over scores points and adds time: a cone is worth a little, a lamp post more, a parked car the most.
- Wrecks within 3 seconds of each other build a combo, up to ×8. The combo multiplies points, not time.
- Landing after more than 0.6 seconds in the air scores an air bonus.
- When the clock runs out the round ends and your best score is kept in the browser.

Every wreck pops a comic starburst, throws debris in the prop's colours and kicks up dust. Sliding or pulling the handbrake leaves skid marks on the road for the rest of the round.

## Sound

The engine rises in pitch with speed, the tyres squeal when the car slides, and every kind of prop breaks with its own sound. The countdown, combos, bonuses and the final seconds have their own cues. Press M to mute; the game remembers it.

The game levels the sound itself: every one-shot sample is scaled to the same loudness when it loads, and all buses pass through a compressor and a limiter before the master volume, so stacked smashes cannot spike. The levels live in `MIX` in `src/audio/mix.ts`.

The sound effects were generated for Wreckline with the ElevenLabs sound effects API and are listed in [ASSETS.md](ASSETS.md). Their prompts live in `src/audio/sound-specs.ts`. To make a missing sound, or to replace one, you need ffmpeg and an ElevenLabs key:

```bash
ELEVENLABS_API_KEY=your-key npm run sounds -- smash-crate --force
```

Without a name it generates every missing file. `--force` replaces files that exist. The script brings every file to the same peak level and trims silence at the start of one-shot sounds.

## How the code is laid out

- `sim/` is the game itself, with no Three.js and no DOM, so it runs and is tested in Node:
  - `round.ts`: the clock, scoring, combos and air bonuses.
  - `town.ts`: the town layout, built from a seed (blocks of buildings, two parks, two car parks, a plaza with ramps, props along every sidewalk).
  - `props.ts`: what each prop is made of, weighs and is worth.
  - `car.ts`: the handling, ported from Rainline's drift model (grip that breaks into a slide, power slides, handbrake turns, brake flicks, and a nitro bar that fills while you drift). Each fixed step it sets the Rapier body's planar velocity and yaw rate while the car is on the ground; Rapier's raycast wheels only hold the car up, so curbs are bumps and collisions, ramps and jumps stay physical. The car rights itself when stuck on its roof.
  - `arena.ts`: the physics world, and which props count as wrecked.
- `src/` draws it and reads input: `render/` (the stage, toon materials, the ink-outline pass, the painted sky and the canvas-painted textures), `world/` (town, props, car), `effects/` (smash bursts, debris, dust and skid marks), `camera/`, `hud/`, `audio/` (the Web Audio player and the mixing rules).
- `tools/generate-sounds.ts` makes the sound files with ElevenLabs.

```bash
npm test
```

```bash
npm run typecheck
```

## Roadmap

1. **Drive and clock** (this): one town, one car, props to smash, the timer and scoring.
2. **Car-on-car combat**: damage by impact speed and angle, car health, wrecking.
3. **Rival cars**: four to six AI opponents that hunt, ram and flee.
4. **Pedestrians**: crowds on the sidewalks that scatter, and score when hit.
5. **Car select**: fast and fragile, balanced, slow and heavy; upgrades between rounds.
6. **Power-ups**: barrels with an electric shock pulse, nitro, mines, extra time and more.
7. **More arenas**: an industrial yard and a stadium bowl.
8. **Polish**: sound, deforming car bodies, touch controls and a leaderboard.

Wreckline is an original game in the vehicular-combat genre. It does not use the name, characters, cars, levels, art or sounds of any existing game.
