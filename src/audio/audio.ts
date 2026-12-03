import type { CarInput, CarState } from '../../sim/car.ts';
import { COMPRESSOR, LIMITER, MIX, MUTE_KEY, engineMix, normaliseGain, parseMuted, pickVariant, sampleRms, skidGain, stealVoice, type Dynamics, type Voice } from './mix.ts';
import { SOUND_DIRECTORY, SOUND_SPECS, soundFiles, type SoundName } from './sound-specs.ts';

export type Bus = 'effects' | 'hud';

export interface GameAudio {
  readonly muted: boolean;
  readonly state: AudioContextState | 'closed';
  unlock(): void;
  toggleMute(): boolean;
  play(name: SoundName, voice: Voice, bus: Bus): void;
  drive(car: CarState, input: CarInput): void;
}

interface Loop {
  readonly gain: GainNode;
  readonly source: AudioBufferSourceNode;
}

interface Playing {
  readonly source: AudioBufferSourceNode;
  readonly end: number;
}

function readMuted(): boolean {
  try {
    return parseMuted(window.localStorage.getItem(MUTE_KEY));
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    return;
  }
}

function level(buffer: AudioBuffer): AudioBuffer {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const gain = normaliseGain(sampleRms(channels));
  for (const channel of channels) for (let i = 0; i < channel.length; i++) channel[i] = (channel[i] ?? 0) * gain;
  return buffer;
}

function dynamics(audio: AudioContext, settings: Dynamics): DynamicsCompressorNode {
  const node = audio.createDynamicsCompressor();
  node.threshold.value = settings.threshold;
  node.knee.value = settings.knee;
  node.ratio.value = settings.ratio;
  node.attack.value = settings.attack;
  node.release.value = settings.release;
  return node;
}

async function decodeAll(): Promise<Map<SoundName, AudioBuffer[]>> {
  const decoder = new OfflineAudioContext(1, 1, MIX.sampleRate);
  const decoded = new Map<SoundName, AudioBuffer[]>();
  await Promise.all(
    SOUND_SPECS.map(async (spec) => {
      const buffers = await Promise.all(
        soundFiles(spec).map(async (file) => {
          try {
            const response = await fetch(new URL(`${SOUND_DIRECTORY}/${file}`, document.baseURI));
            const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
            return spec.loop ? buffer : level(buffer);
          } catch {
            return null;
          }
        }),
      );
      decoded.set(spec.name, buffers.filter((buffer): buffer is AudioBuffer => buffer !== null));
    }),
  );
  return decoded;
}

export function createAudio(): GameAudio {
  let muted = readMuted();
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  const buses = new Map<Bus | 'engine', GainNode>();
  const buffers = new Map<SoundName, AudioBuffer[]>();
  const lastVariant = new Map<SoundName, number>();
  const playing: Playing[] = [];
  const loops = new Map<SoundName, Loop>();
  const decoding = decodeAll().then((decoded) => {
    for (const [name, variants] of decoded) buffers.set(name, variants);
  });

  function startLoop(audio: AudioContext, name: SoundName, bus: GainNode): void {
    const buffer = buffers.get(name)?.[0];
    if (!buffer) return;
    const gain = audio.createGain();
    gain.gain.value = 0;
    gain.connect(bus);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
    loops.set(name, { gain, source });
  }

  async function open(): Promise<void> {
    const audio = new AudioContext();
    context = audio;
    void audio.resume();
    window.addEventListener('keydown', () => void audio.resume(), { once: true });
    window.addEventListener('pointerdown', () => void audio.resume(), { once: true });
    master = audio.createGain();
    master.gain.value = muted ? 0 : MIX.master;
    master.connect(audio.destination);
    const limiter = dynamics(audio, LIMITER);
    limiter.connect(master);
    const compressor = dynamics(audio, COMPRESSOR);
    compressor.connect(limiter);
    for (const [bus, level] of [['engine', MIX.engineBus], ['effects', MIX.effectsBus], ['hud', MIX.hudBus]] as const) {
      const node = audio.createGain();
      node.gain.value = level;
      node.connect(compressor);
      buses.set(bus, node);
    }
    await decoding;
    const engine = buses.get('engine');
    if (engine) for (const name of ['engine-low', 'engine-high', 'skid'] as const) startLoop(audio, name, engine);
  }

  function glide(param: AudioParam, value: number, audio: AudioContext): void {
    param.setTargetAtTime(value, audio.currentTime, MIX.engineGlide);
  }

  return {
    get muted() {
      return muted;
    },
    get state() {
      return context?.state ?? 'closed';
    },
    unlock() {
      if (context) {
        void context.resume();
        return;
      }
      void open();
    },
    toggleMute() {
      muted = !muted;
      writeMuted(muted);
      if (context && master) glide(master.gain, muted ? 0 : MIX.master, context);
      return muted;
    },
    play(name, voice, bus) {
      const audio = context;
      const output = buses.get(bus);
      const variants = buffers.get(name);
      if (!audio || !output || !variants || variants.length === 0) return;
      const index = pickVariant(variants.length, lastVariant.get(name) ?? -1, Math.random());
      lastVariant.set(name, index);
      const buffer = variants[index];
      if (!buffer) return;
      const slot = stealVoice(playing.map((entry) => entry.end), audio.currentTime);
      playing[slot]?.source.stop();
      const gain = audio.createGain();
      gain.gain.value = voice.gain;
      gain.connect(output);
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = voice.rate;
      source.connect(gain);
      source.onended = () => gain.disconnect();
      source.start();
      playing[slot] = { source, end: audio.currentTime + buffer.duration / voice.rate };
    },
    drive(car, input) {
      const audio = context;
      if (!audio) return;
      const engine = engineMix(car, input);
      const low = loops.get('engine-low');
      const high = loops.get('engine-high');
      const skid = loops.get('skid');
      if (low) {
        glide(low.gain.gain, engine.lowGain, audio);
        glide(low.source.playbackRate, engine.rate, audio);
      }
      if (high) {
        glide(high.gain.gain, engine.highGain, audio);
        glide(high.source.playbackRate, engine.highRate, audio);
      }
      if (skid) glide(skid.gain.gain, skidGain(car, input), audio);
    },
  };
}
