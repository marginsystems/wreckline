# Wreckline

An arcade wrecking game on Three.js and Rapier, in TypeScript. It runs in the browser with no server. See [README.md](README.md) for how to run it and how the code is laid out.

## Code comments

Do not write comments in code. No block comments, no line comments, no JSDoc, no docstrings used as comments, no TODO notes.

Names, types and tests carry the meaning. A comment that explains a change, a workaround, a tuning value or a ticket belongs in the commit, the issue or the PR.

This applies to TypeScript and CSS. It does not apply to Markdown or user-facing copy. `test/rules.test.ts` enforces it.

## Types

Game code is TypeScript with `strict` on. Do not add `.js` files.

Give every state object and function a real type. Do not use `any`, `@ts-ignore` or `@ts-expect-error`. Do not use the non-null `!`; check the value instead. Prefer a discriminated union over a string field plus optional fields. `test/rules.test.ts` enforces this.

Run `npm run typecheck` and get zero errors before every PR.

## Tests

Name a test file exactly after the file it tests, in the same directory: `foo.ts` is tested by `foo.test.ts`. Run `npm test`.

Everything in `sim/` is TypeScript with no Three.js and no DOM (Rapier is fine; it runs in Node), so the rules, the town and the driving are tested in Node. A change to how the car drives, how props count as wrecked, or how the clock and score work goes in `sim/` with a test, never in `src/`.

## Tuning values

Every tuning number lives in a named constant object at the top of its file (`CAR` in `sim/car.ts`, `ROUND` in `sim/round.ts`, `TOWN` in `sim/town.ts`, `CHASE` in `src/camera/chase-camera.ts`, `RENDER` in `src/render/stage.ts`, and so on). Do not put a bare number in the middle of a function.

## Motion

Every user-visible change in the HUD animates with spring motion: panels, text that appears or changes, and numbers that jump. Nothing may change from one frame to the next.

Use the springs in [src/ui-spring.ts](src/ui-spring.ts): the `--spring-snappy`, `--spring-smooth` and `--spring-bouncy` CSS easings with their `-ms` durations, `createSwapText` in `src/hud/swap-text.ts` for text that swaps, or `stepSpring` for motion driven from code. The timer and score roll toward new values instead of jumping. Do not write ad-hoc CSS timings or cubic-bezier curves.

No thick or bright borders, outlines or focus rings, no pill-shaped radii, and small corner radii. Glass panels are clean and transparent, with no `backdrop-filter`.

## Look

The picture is a cel-shaded comic book: hand-inked outlines, flat bands of light and shade, and painted textures. Keep new art in that style.

- The scene renders at full resolution, with the pixel ratio capped at `RENDER.maxPixelRatio`. Nothing is pixelated.
- Every lit surface uses `toon()` from `src/render/toon.ts`, so light falls in the soft-edged bands of `TOON.bands` and every surface gets the same rim light. Do not add `MeshStandardMaterial` or other smooth-lit materials.
- Outlines come from the screen-space pass in `src/render/ink-pass.ts`, which finds edges in depth and normals. Do not add inverted-hull outlines or line meshes; give a model real silhouette and creases and the pass inks them.
- Textures are painted on canvases at load in `src/render/painted-textures.ts`: flat colour, soft blotches, and ink lines drawn with `inkLine`. Paint ink into a texture only for detail the geometry does not have (window frames, signs, cracks).
- Models carry detail in shape, not in polygon soup: bevelled extruded bodies, real wheel arches, rims and spokes, and 12 to 22 sided cylinders.
- Shop signs use made-up names. Never a real brand.

## Rendering budget

- Repeated props are one `InstancedMesh` per kind. Static town pieces are merged into one geometry per material.
- Only props whose bodies are awake update their instance matrices each frame.
- The shadow map follows the car and covers `RENDER.shadowReach` metres around it.
- The ink pass costs one extra scene render with a normal override material, plus one full-screen composite. Keep it to that: no further full-scene passes.
- Keep a frame at or under about 120 draw calls across all passes with smash effects on screen, checked with `renderer.info` with `autoReset` off.
- Smash effects and skid marks are one `InstancedMesh` each (`src/effects/fx-view.ts`), hidden while empty. Their motion lives in `src/effects/fx.ts` with tests, every number in `FX`. Skid marks are left out of the ink pass with `stage.hideFromInk`.

## Content

Wreckline is an original game in the vehicular-combat genre. Never use the name, characters, cars, levels, art, sounds or power-up names of an existing game, and never use a real car brand, logo or livery.

Pedestrians, when they arrive, are generic made-up people. They never depict real people or single out any real group (ethnicity, religion, nationality and so on), and no level recreates a real attack or a real place's crowd event.

## Assets

This repository is open source. Only commit files that may be redistributed: CC0, CC BY 4.0 with credit, or own work. Anything that is not made in code gets a row in an `ASSETS.md` with its source and licence.

Sound effects come from `npm run sounds`, which generates them with ElevenLabs on a paid plan (commercial use allowed) and rewrites `ASSETS.md`. Never commit an API key; the script reads `ELEVENLABS_API_KEY` from the environment.

## Sound

- Every sound plays through `createAudio` in `src/audio/audio.ts`, on the engine, effects or HUD bus. No `new Audio()` or extra `AudioContext`.
- How loud and how high a sound plays is decided in `src/audio/mix.ts` from game state, with every number in `MIX`, and is tested in `mix.test.ts`.
- A new sound is a new entry in `SOUND_SPECS` plus the generated file. Prefer two or three variants for sounds that repeat often.

## Running things

Verify with `npm run typecheck`, `npm test` and `npm run build`. Start the dev server only when the person asked to see or play the game in that session.

## Pull requests

Never push to `main`. Every change goes on a branch and lands through a pull request. One feature per PR.

## Files and shell

Never run `rm -r` or `rm -rf` on a path built from a shell variable. Write temporary files into a fresh, uniquely named folder.
