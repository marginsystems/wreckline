# Wreckline

An arcade car-combat game in the browser, on Three.js, Rapier and TypeScript. Six cars line up on a grid in a cel-shaded, comic-book town; at GO everyone goes hunting. Ram the rivals, wreck them, and be the last car running before the clock hits zero. There is no shooting: your car is the weapon.

Open source under the MIT licence. The town, the cars and the props are built in code, and the textures are drawn on canvases at load. The pedestrians are CC0 models and animations by Quaternius, dressed in code (see [People](#people)).

If you enjoy the game or find the code useful, please [star the repository](https://github.com/marginsystems/wreckline): it helps other players and developers find it.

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
| Space | Handbrake: starts a drift |
| Shift | Nitro: fills while you drift, burns for a burst of speed |
| Mouse left and right | Swing the view around the car; it springs back behind you when the mouse rests |
| R | Flip the car back over |
| Enter | Start, or start again |
| M | Sound on or off |

A gamepad works too: triggers drive and brake, the left stick steers, X is the handbrake and A or Start begins a round.

## How a round works

- You and five rivals start on a grid. A flag starter at the side of the road raises the chequered flag through the 3, 2, 1 countdown and sweeps it on go. The clock starts at 75 seconds.
- Each rival drives a different made-up car: the light Hornet, the armoured Brick van, the Bruiser pickup with a big front ram, the Stinger coupe with side blades, and the long Sledge. They pick a target (often you, sometimes each other), lead it, route around blocks along the roads, back out when stuck, and use the handbrake and nitro.
- When two race cars touch, each damages the other. Damage grows with how hard the hit is and with who drove into whom, is multiplied by the weapon on the part of the attacker that made contact (front ram, side blades or rear spikes), and is divided by the victim's armour. A car at zero health is wrecked and stays where it stopped.
- Pedestrians walk the footpaths, cross at corners and run from cars heading their way. Knocking one over scores points and adds time; rivals knock them over too, but only your hits count.
- Only race damage and pedestrians score: points for every point of damage you deal, a big bonus for each car you wreck, points for each pedestrian you bowl over, and time added for all three. Props and parked cars still smash and fly, but they score nothing.
- Pickups float over roads, plazas, car parks and parks, and come back 18 seconds after someone takes one. Repair restores health, Armour cuts the damage you take, Ram, Blades and Spikes raise your front, side or rear weapon a level (up to 3), Nitro fills the boost bar, and +Time adds 8 seconds. Rivals take them too: a badly hurt rival goes for repairs and armour. Pickups never score points.
- Hits within 3 seconds of each other build a combo, up to ×8. The combo multiplies points, not time.
- Wreck every rival to win. The round is lost when your car is wrecked or the clock runs out. Your best score is kept in the browser.

Every smash pops a comic starburst, throws debris in the prop's colours and kicks up dust. Sliding or pulling the handbrake leaves skid marks on the road for the rest of the round.

## Sound

The engine rises in pitch with speed, the tyres squeal when the car slides, and every kind of prop breaks with its own sound. The countdown, combos, bonuses and the final seconds have their own cues. Press M to mute; the game remembers it.

The game levels the sound itself: every one-shot sample is scaled to the same loudness when it loads, and all buses pass through a compressor and a limiter before the master volume, so stacked smashes cannot spike. The levels live in `MIX` in `src/audio/mix.ts`.

The sound effects were generated for Wreckline with the ElevenLabs sound effects API and are listed in [ASSETS.md](ASSETS.md). Their prompts live in `src/audio/sound-specs.ts`. To make a missing sound, or to replace one, you need ffmpeg and an ElevenLabs key:

```bash
ELEVENLABS_API_KEY=your-key npm run sounds -- smash-crate --force
```

Without a name it generates every missing file. `--force` replaces files that exist. The script brings every file to the same peak level and trims silence at the start of one-shot sounds.

## People

The pedestrians are the Quaternius [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) (a man and a woman with faces, eyes, eyebrows and four hairstyles) moved by clips from the [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html), both CC0. The bodies come in underwear, so `tools/build-people.ts` cuts them along a neckline, sleeve, waist, hem and shoe line, tags every vertex with a clothing region, smooths the clothed parts and pushes them out a little, adds a skirt, decimates the body and writes three small files to `public/models/people/`. The game picks a skin tone, hair colour, top, bottoms and shoes for every person.

At load the game samples each clip on the CPU and bakes the skinned poses into morph targets, so each of the four body and hair combinations draws as one instanced mesh, and the ink outlines and shadows follow the pose. To rebuild the files, download both packs and run:

```bash
npm run people -- "path/to/Universal Base Characters[Standard]" "path/to/UAL1_Standard.glb"
```

## How the code is laid out

- `sim/` is the game itself, with no Three.js and no DOM, so it runs and is tested in Node:
  - `round.ts`: the clock, scoring from race damage and wrecks, combos, and how a round ends.
  - `roster.ts`: the six cars (size, mass, speed, grip, health, armour, weapons).
  - `damage.ts`: the contact damage rule (zones, weapons, armour, who hit whom).
  - `rivals.ts`: the rival drivers.
  - `pickups.ts`: where pickups sit, who takes them, and what each one does to a car.
  - `pedestrians.ts`: the crowd: walking the footpaths, crossing, fleeing cars, getting knocked over and coming back.
  - `town.ts`: the town layout, built from a seed (blocks of buildings, two parks, two car parks, a plaza with ramps, props along every sidewalk).
  - `props.ts`: what each prop is made of and weighs.
  - `car.ts`: the handling, ported from Rainline: its steering curve and speed-dependent steering rate, and its yaw model, which follows the front wheels at low speed and a lateral grip limit at speed (raised for Wreckline's 14 m streets). The car grips through turns, under throttle or brakes, and only the handbrake starts a slide (handbrake drifts and low-speed handbrake donuts, plus a nitro bar that fills while you drift). While grounded the handling owns the yaw rate, so Rapier's angular damping only settles pitch and roll. Each fixed step it sets the Rapier body's planar velocity and yaw rate while the car is on the ground; Rapier's raycast wheels only hold the car up, so curbs are bumps and collisions, ramps and jumps stay physical. The car rights itself when stuck on its roof.
  - `camera-boom.ts` and `camera-look.ts`: the chase camera's rules: what blocks it, rising over rival cars, and the mouse swing that springs back behind the car.
  - `arena.ts`: the physics world, the start grid, car-to-car contact damage, and which props count as knocked over.
- `src/` draws it and reads input: `render/` (the stage, toon materials, the ink-outline pass, the painted sky and the canvas-painted textures), `world/` (town, props, the six race cars and their weapons, the flag starter and the pickups, and the crowd: `crowd-paint.ts` dresses each person, `crowd-motion.ts` picks and blends the walk, jog, idle, talk and knocked-down clips from the walker's state, `crowd-bake.ts` bakes the clips into morph targets, and `pedestrian-view.ts` draws them), `effects/` (smash bursts, debris, dust and skid marks), `camera/`, `hud/`, `audio/` (the Web Audio player and the mixing rules).
- `tools/generate-sounds.ts` makes the sound files with ElevenLabs, and `tools/build-people.ts` builds the pedestrian models from the Quaternius packs.

```bash
npm test
```

```bash
npm run typecheck
```

## Roadmap

1. **Drive and clock**: one town, one car, props to smash, the timer. Done.
2. **Car-on-car combat**: damage by impact and weapon zone, car health, wrecking. Done.
3. **Rival cars**: five AI opponents that hunt and ram. Done.
4. **Pedestrians**: crowds on the sidewalks that scatter, and score when hit. Done.
5. **Car select**: fast and fragile, balanced, slow and heavy; upgrades between rounds.
6. **Power-ups**: repair, armour, weapon upgrades, nitro and extra time. Done.
7. **More arenas**: an industrial yard and a stadium bowl.
8. **Polish**: sound, deforming car bodies, touch controls and a leaderboard.

Wreckline is an original game in the vehicular-combat genre. It does not use the name, characters, cars, levels, art or sounds of any existing game.
