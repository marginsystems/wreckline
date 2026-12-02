export interface SoundSpec {
  readonly name: string;
  readonly prompt: string;
  readonly seconds: number;
  readonly variants: number;
  readonly loop: boolean;
  readonly influence: number;
}

export const SOUND_SPECS = [
  { name: 'engine-low', prompt: 'Big American V8 muscle car engine idling, deep lumpy low rumble, steady constant RPM, exterior recording, no revving, seamless loop', seconds: 4, variants: 1, loop: true, influence: 0.6 },
  { name: 'engine-high', prompt: 'Big American V8 muscle car engine at high steady RPM under full throttle, aggressive roar, constant pitch, exterior recording, seamless loop', seconds: 4, variants: 1, loop: true, influence: 0.6 },
  { name: 'skid', prompt: 'Car tyres screeching on dry asphalt, continuous sustained skid squeal, constant level, seamless loop', seconds: 3, variants: 1, loop: true, influence: 0.6 },
  { name: 'smash-cone', prompt: 'A car hits a plastic traffic cone, hollow plastic thwack, cone bounces and clatters along the road', seconds: 1.2, variants: 2, loop: false, influence: 0.5 },
  { name: 'smash-crate', prompt: 'A car smashes through a wooden crate, planks crack and splinter, wood debris scatters', seconds: 1.5, variants: 2, loop: false, influence: 0.5 },
  { name: 'smash-barrel', prompt: 'A car hits a steel oil drum, loud hollow metallic bong, the drum tumbles and rolls on asphalt', seconds: 1.6, variants: 2, loop: false, influence: 0.5 },
  { name: 'smash-bin', prompt: 'A car knocks over a metal trash can, clanging can, lid flies off and rattles on the street', seconds: 1.5, variants: 2, loop: false, influence: 0.5 },
  { name: 'smash-hydrant', prompt: 'A car crashes into a cast iron fire hydrant, heavy metal clunk, then water bursts out with a gushing spray', seconds: 2.2, variants: 1, loop: false, influence: 0.5 },
  { name: 'smash-mailbox', prompt: 'A car slams into a metal street mailbox, sheet metal crunch and dent, letters rustle', seconds: 1.2, variants: 1, loop: false, influence: 0.5 },
  { name: 'smash-bench', prompt: 'A car smashes a park bench, wooden slats snap, iron frame clanks on pavement', seconds: 1.5, variants: 1, loop: false, influence: 0.5 },
  { name: 'smash-lamp', prompt: 'A car knocks down a metal street lamp post, pole bends with a deep metal groan, glass lamp shatters as it hits the ground', seconds: 2.2, variants: 1, loop: false, influence: 0.5 },
  { name: 'smash-parked', prompt: 'A car rams into a parked car at speed, heavy crunching metal, breaking headlight glass, debris skittering', seconds: 1.8, variants: 2, loop: false, influence: 0.5 },
  { name: 'impact-wall', prompt: 'A car body slams into a concrete wall, heavy dull thud with crumpling sheet metal', seconds: 1, variants: 2, loop: false, influence: 0.5 },
  { name: 'land', prompt: 'A car lands hard on asphalt after a jump, suspension bottoms out with a heavy thud and a spring creak', seconds: 0.8, variants: 1, loop: false, influence: 0.5 },
  { name: 'beep', prompt: 'Single short arcade racing game countdown beep, clean square wave tone, no echo', seconds: 0.5, variants: 1, loop: false, influence: 0.7 },
  { name: 'go', prompt: 'Arcade racing game start signal, one bright higher pitched beep tone, short and punchy, no echo', seconds: 0.7, variants: 1, loop: false, influence: 0.7 },
  { name: 'bonus', prompt: 'Arcade game time bonus pickup chime, bright quick rising two-note bell sparkle', seconds: 0.6, variants: 1, loop: false, influence: 0.7 },
  { name: 'combo', prompt: 'Arcade game combo multiplier increase, quick punchy rising synth blip', seconds: 0.5, variants: 1, loop: false, influence: 0.7 },
  { name: 'tick', prompt: 'Single sharp dry clock tick, close mic, no reverb', seconds: 0.5, variants: 1, loop: false, influence: 0.7 },
  { name: 'time-up', prompt: 'Game show time up buzzer, loud harsh electric buzz, one long blast', seconds: 1.2, variants: 1, loop: false, influence: 0.7 },
  { name: 'click', prompt: 'Arcade menu confirm button press, short crisp mechanical click with a tiny chime', seconds: 0.5, variants: 1, loop: false, influence: 0.7 },
] as const satisfies readonly SoundSpec[];

export type SoundName = (typeof SOUND_SPECS)[number]['name'];

export const SOUND_DIRECTORY = 'sounds';

export function soundFiles(spec: SoundSpec): string[] {
  return Array.from({ length: spec.variants }, (_, i) => `${spec.name}-${i + 1}.mp3`);
}
