import { publicAsset } from '../../app/publicAssets';
import { createMusicBuffer } from './flightMusic';

const cues = ['wing', 'hit', 'die'] as const;
const volumes = { wing: .5, hit: .5, die: .4 };
type Cue = typeof cues[number];

export function createFlightSounds() {
  let context: AudioContext | undefined;
  let music: AudioBufferSourceNode | undefined;
  let musicBuffer: AudioBuffer | undefined;
  let musicOffset = 0;
  let musicStartedAt = 0;
  const buffers = new Map<Cue, Promise<AudioBuffer | undefined>>();

  function unlock() {
    try {
      const audio = context ??= new AudioContext();
      void audio.resume().catch(() => {});
      for (const cue of cues) {
        if (buffers.has(cue)) continue;
        buffers.set(cue, fetch(publicAsset(`gesture-flappy-bird/audio/${cue}.wav`))
          .then(response => {
            if (!response.ok) throw new Error(`Unable to load flight cue ${cue}`);
            return response.arrayBuffer();
          }).then(bytes => audio.decodeAudioData(bytes)).catch(() => undefined));
      }
    } catch { /* Sound is optional on devices without Web Audio. */ }
  }

  function play(cue: Cue, delay = 0) {
    const audio = context;
    const requested = performance.now();
    void buffers.get(cue)?.then(buffer => {
      if (!buffer || audio !== context || audio?.state !== 'running' || performance.now() - requested > 600) return;
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      source.buffer = buffer;
      gain.gain.value = volumes[cue];
      source.connect(gain).connect(audio.destination);
      source.start(audio.currentTime + delay);
    }).catch(() => {});
  }

  function startMusic() {
    const audio = context;
    if (!audio || audio.state !== 'running' || music) return;
    try {
      musicBuffer ??= createMusicBuffer(audio);
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      source.buffer = musicBuffer;
      source.loop = true;
      gain.gain.value = .18;
      source.connect(gain).connect(audio.destination);
      musicStartedAt = audio.currentTime;
      source.start(musicStartedAt, musicOffset);
      music = source;
    } catch { /* Audio is optional. */ }
  }

  function stopMusic(reset = false) {
    if (music && context && musicBuffer) {
      musicOffset = (musicOffset + context.currentTime - musicStartedAt) % musicBuffer.duration;
      music.stop();
      music = undefined;
    }
    if (reset) musicOffset = 0;
  }

  function close() {
    const audio = context;
    stopMusic(true);
    context = undefined;
    musicBuffer = undefined;
    buffers.clear();
    if (audio) void audio.close().catch(() => {});
  }

  return { unlock, play, startMusic, stopMusic, close };
}
