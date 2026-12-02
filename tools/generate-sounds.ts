import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SOUND_DIRECTORY, SOUND_SPECS, soundFiles, type SoundSpec } from '../src/audio/sound-specs.ts';

const GENERATOR = {
  endpoint: 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128',
  model: 'eleven_text_to_sound_v2',
  outDirectory: join('public', SOUND_DIRECTORY),
  assetsFile: 'ASSETS.md',
  attempts: 4,
  retryMs: 3000,
  peakDb: -1,
  leadSilenceDb: -45,
  bitrate: '128k',
} as const;

const key = process.env.ELEVENLABS_API_KEY;

const force = process.argv.includes('--force');
const renormalise = process.argv.includes('--normalise');
const only = process.argv.filter((arg) => !arg.startsWith('--')).slice(2);

async function generate(spec: SoundSpec, file: string, apiKey: string): Promise<void> {
  const path = join(GENERATOR.outDirectory, file);
  const raw = `${path}.raw`;
  for (let attempt = 1; ; attempt++) {
    try {
      await request(spec, file, apiKey, raw);
      break;
    } catch (error) {
      if (attempt >= GENERATOR.attempts) throw error;
      console.log(`retrying ${file}`);
      await new Promise((resolve) => setTimeout(resolve, GENERATOR.retryMs * attempt));
    }
  }
  normalise(raw, path, spec.loop);
  unlinkSync(raw);
  console.log(`wrote ${file}`);
}

async function request(spec: SoundSpec, file: string, apiKey: string, target: string): Promise<void> {
  const response = await fetch(GENERATOR.endpoint, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ text: spec.prompt, duration_seconds: spec.seconds, prompt_influence: spec.influence, loop: spec.loop, model_id: GENERATOR.model }),
  });
  if (!response.ok) throw new Error(`${file}: ${response.status} ${await response.text()}`);
  writeFileSync(target, Buffer.from(await response.arrayBuffer()));
}

function peakOf(path: string, filters: string): number {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-i', path, '-af', `${filters}volumedetect`, '-f', 'null', '-'], { encoding: 'utf8' });
  const match = /max_volume: (-?[\d.]+) dB/.exec(result.stderr);
  if (!match?.[1]) throw new Error(`could not measure the peak of ${path}`);
  return Number(match[1]);
}

export function normalise(source: string, target: string, loop: boolean): void {
  const trim = loop ? '' : `silenceremove=start_periods=1:start_threshold=${GENERATOR.leadSilenceDb}dB,`;
  const gain = GENERATOR.peakDb - peakOf(source, trim);
  const temporary = `${target}.tmp.mp3`;
  const result = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', source, '-af', `${trim}volume=${gain.toFixed(2)}dB`, '-b:a', GENERATOR.bitrate, temporary]);
  if (result.status !== 0) throw new Error(`ffmpeg failed on ${source}`);
  renameSync(temporary, target);
}

function assetsTable(): string {
  const rows = SOUND_SPECS.flatMap((spec) => soundFiles(spec).map((file) => `| \`public/${SOUND_DIRECTORY}/${file}\` | Generated with the ElevenLabs sound effects API (${GENERATOR.model}) on a paid plan, which grants commercial use. Prompt: "${spec.prompt}" | Generated for Wreckline; the ElevenLabs paid plan grants commercial use, and the files ship with the game |`));
  return ['# Assets', '', 'Everything else in this repository is made in code. These files are not.', '', '| File | Source | Licence |', '| --- | --- | --- |', ...rows, ''].join('\n');
}

mkdirSync(GENERATOR.outDirectory, { recursive: true });
for (const spec of SOUND_SPECS) {
  if (only.length > 0 && !only.includes(spec.name)) continue;
  for (const file of soundFiles(spec)) {
    const path = join(GENERATOR.outDirectory, file);
    if (!force && existsSync(path)) {
      if (renormalise) normalise(path, path, spec.loop);
      continue;
    }
    if (!key) {
      console.error('Set ELEVENLABS_API_KEY to generate sounds.');
      process.exit(1);
    }
    await generate(spec, file, key);
  }
}
writeFileSync(GENERATOR.assetsFile, assetsTable());
