// Original synthesized score and cues. All audio is generated locally, with no external samples.
const rate = 22050;
type Sound = 'forest' | 'start' | 'reward' | 'hit' | 'over';
const volumes = { forest: .26, start: .42, reward: .16, hit: .49, over: .38 };
const bars = [
  [72, 76, 79, 81, 79, 0, 76, 0], [74, 77, 81, 84, 81, 77, 0, 74],
  [76, 79, 84, 86, 84, 79, 76, 0], [74, 79, 83, 81, 79, 0, 74, 0],
  [72, 76, 79, 84, 81, 79, 76, 0], [69, 72, 76, 79, 76, 72, 0, 69],
  [74, 77, 81, 84, 81, 77, 74, 0], [71, 74, 79, 81, 79, 74, 0, 0],
];

function render(audio: AudioContext, sound: Sound) {
  const beat = .48;
  const duration = { forest: bars.length * beat * 4, start: .48, reward: .18, hit: .22, over: .84 }[sound];
  const buffer = audio.createBuffer(1, Math.round(duration * rate), rate);
  const data = buffer.getChannelData(0);
  function note(midi: number, at: number, length: number, volume: number, color = .24) {
    const offset = Math.round(at * rate);
    const size = Math.min(Math.round(length * rate), data.length - offset);
    const phase = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / rate;
    for (let i = 0; i < size; i++) {
      const t = i * phase;
      const envelope = Math.min(1, i / 90) * (1 - i / size) ** 2;
      data[offset + i] += volume * envelope * (Math.sin(t) + color * Math.sin(3 * t) + .08 * Math.sin(7 * t));
    }
  }
  if (sound === 'forest') {
    const bass = [48, 50, 48, 43, 48, 45, 50, 43];
    bars.forEach((bar, index) => {
      const at = index * beat * 4;
      bar.forEach((pitch, step) => { if (pitch) note(pitch, at + step * beat / 2, .22, .34); });
      [0, 1, 2, 3].forEach(step => note(bass[index] + (step % 2 ? 7 : 0), at + step * beat, .36, .24, .09));
    });
  } else if (sound === 'start') {
    [72, 76, 79, 84].forEach((pitch, i) => note(pitch, i * .075, .23, .5));
  } else if (sound === 'reward') {
    note(84, 0, .12, .28, .1);
    note(91, .045, .13, .2, .08);
  } else if (sound === 'over') {
    [79, 76, 74, 72].forEach((pitch, i) => note(pitch, i * .145, .38, .42, .12));
  } else {
    let seed = 1281;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const t = i / rate;
      const noise = seed / 2147483648 - 1;
      data[i] = Math.min(1, i / 30) * (.54 * Math.sin(2 * Math.PI * (112 * t - 175 * t * t)) * Math.exp(-24 * t) + .43 * noise * Math.exp(-60 * t));
    }
  }
  return buffer;
}

export function createForestSounds() {
  let audio: AudioContext | undefined;
  let music: AudioBufferSourceNode | undefined;
  let offset = 0;
  let startedAt = 0;
  const buffers = new Map<Sound, AudioBuffer>();
  const effects = new Set<AudioBufferSourceNode>();

  function unlock() {
    try {
      const context = audio ??= new AudioContext();
      return context.resume().catch(() => {});
    } catch { return Promise.resolve(); }
  }

  function play(sound: Sound, delay = 0) {
    const context = audio;
    if (!context || context.state !== 'running') return;
    try {
      let buffer = buffers.get(sound);
      if (!buffer) { buffer = render(context, sound); buffers.set(sound, buffer); }
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = sound === 'forest';
      gain.gain.value = volumes[sound];
      source.connect(gain).connect(context.destination);
      source.onended = () => { effects.delete(source); source.disconnect(); gain.disconnect(); };
      if (source.loop) {
        startedAt = context.currentTime;
        source.start(startedAt, offset);
        music = source;
      } else {
        source.start(context.currentTime + delay);
        effects.add(source);
      }
    } catch { /* Audio is optional. */ }
  }

  function stopMusic(reset = false) {
    if (music && audio && music.buffer) {
      offset = (offset + audio.currentTime - startedAt) % music.buffer.duration;
      music.stop();
      music = undefined;
    }
    if (reset) offset = 0;
  }

  function stopEffects() {
    effects.forEach(source => source.stop());
    effects.clear();
  }

  return {
    unlock,
    follow(active: boolean) {
      if (active) { if (!music) play('forest'); }
      else stopMusic();
    },
    start() { stopMusic(true); stopEffects(); play('start'); },
    reward() { play('reward'); },
    crash() { stopMusic(true); play('hit'); play('over', .24); },
    silence() { stopMusic(); stopEffects(); },
    close() {
      stopMusic(true);
      stopEffects();
      const context = audio;
      audio = undefined;
      buffers.clear();
      if (context) void context.close().catch(() => {});
    },
  };
}
