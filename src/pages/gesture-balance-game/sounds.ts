const cues = {
  start: [[0, 523, 659, .13], [.09, 784, 1047, .19]],
  jump: [[0, 330, 740, .15]],
  drop: [[0, 490, 170, .17]],
  lean: [[0, 260, 410, .095]],
  clear: [[0, 784, 880, .12], [.075, 1175, 1319, .19]],
  candy: [[0, 880, 1047, .1], [.07, 1319, 1568, .16]],
  collision: [[0, 170, 60, .24]],
  fall: [[0, 540, 220, .32], [.21, 220, 65, .45]],
  end: [[.18, 392, 392, .19], [.32, 330, 330, .2], [.48, 262, 262, .36]],
} as const;

type Music = 'menu' | 'run';
const tracks = {
  menu: {
    bpm: 82,
    bass: [48, 43, 45, 41],
    melody: [[72, 76, 79, 76], [71, 74, 79, 74], [72, 76, 81, 76], [69, 72, 77, 74]],
  },
  run: {
    bpm: 126,
    bass: [48, 45, 41, 43],
    melody: [[72, 76, 79, 76, 84, 79, 76, 79], [81, 76, 72, 76, 81, 84, 81, 76], [77, 81, 84, 81, 77, 72, 77, 81], [79, 83, 86, 83, 79, 74, 71, 74]],
  },
};

function renderLoop(context: AudioContext, mode: Music) {
  const track = tracks[mode];
  const beat = 60 / track.bpm;
  const rate = 22050;
  const buffer = context.createBuffer(1, Math.round(track.bass.length * 4 * beat * rate), rate);
  const samples = buffer.getChannelData(0);
  function note(midi: number, at: number, duration: number, level: number, bell = false) {
    const start = Math.round(at * rate);
    const count = Math.round(duration * rate);
    const pitch = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12);
    for (let frame = 0; frame < count; frame++) {
      const time = frame / rate;
      const envelope = Math.min(1, time / .012, (count - frame) / (rate * .04)) * Math.exp(-3 * time / duration);
      const wave = Math.sin(pitch * time) + (bell ? .24 * Math.sin(pitch * 2.01 * time) : .1 * Math.sin(pitch * 2 * time));
      samples[(start + frame) % samples.length] += wave * envelope * level;
    }
  }
  for (const [bar, melody] of track.melody.entries()) {
    const at = bar * 4 * beat;
    const root = track.bass[bar];
    melody.forEach((midi, index) => note(midi, at + index * 4 * beat / melody.length, beat * (mode === 'menu' ? 1.35 : .48), .22, true));
    for (let pulse = 0; pulse < 4; pulse += mode === 'menu' ? 2 : 1) {
      note(root + (pulse % 2 ? 7 : 0), at + pulse * beat, beat * .78, .24);
      if (mode === 'run') note(31, at + pulse * beat, .09, .14);
    }
  }
  return buffer;
}

export function createBalanceSounds() {
  let context: AudioContext | undefined;
  let desired: Music | null = 'menu';
  let active: { mode: Music; source: AudioBufferSourceNode; gain: GainNode } | undefined;
  const buffers = new Map<Music, AudioBuffer>();

  function syncMusic() {
    if (!context || context.state !== 'running' || active?.mode === desired) return;
    const now = context.currentTime;
    if (active) {
      active.gain.gain.setTargetAtTime(0, now, .035);
      active.source.stop(now + .16);
      active = undefined;
    }
    if (!desired) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    let buffer = buffers.get(desired);
    if (!buffer) {
      buffer = renderLoop(context, desired);
      buffers.set(desired, buffer);
    }
    source.buffer = buffer;
    source.loop = true;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(desired === 'menu' ? .19 : .23, now + .15);
    source.connect(gain);
    gain.connect(context.destination);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start(now);
    active = { mode: desired, source, gain };
  }

  return {
    unlock() {
      try {
        const current = context ??= new AudioContext();
        void current.resume().then(() => { if (context === current) syncMusic(); }).catch(() => undefined);
      } catch { /* Audio is optional on unsupported devices. */ }
    },
    music(mode: Music | null) {
      desired = mode;
      syncMusic();
    },
    play(cue: keyof typeof cues) {
      if (!context || context.state !== 'running') return;
      for (const [delay, from, to, duration] of cues[cue]) {
        const at = context.currentTime + delay;
        const tone = context.createOscillator();
        const gain = context.createGain();
        tone.type = 'triangle';
        tone.frequency.setValueAtTime(from, at);
        tone.frequency.exponentialRampToValueAtTime(to, at + duration);
        gain.gain.setValueAtTime(.001, at);
        gain.gain.linearRampToValueAtTime(cue === 'lean' ? .045 : .12, at + .012);
        gain.gain.exponentialRampToValueAtTime(.001, at + duration);
        tone.connect(gain);
        gain.connect(context.destination);
        tone.onended = () => { tone.disconnect(); gain.disconnect(); };
        tone.start(at);
        tone.stop(at + duration);
      }
    },
    close() {
      if (context) void context.close().catch(() => undefined);
      context = undefined;
      active = undefined;
      desired = 'menu';
      buffers.clear();
    },
  };
}
