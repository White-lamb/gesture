// An original eight-bar arcade loop. One shared beat grid keeps the loop seamless.
const melody = [
  [76, 0, 79, 81, 79, 0, 74, 76], [72, 0, 76, 79, 77, 76, 74, 0],
  [74, 0, 77, 81, 84, 81, 79, 0], [76, 0, 79, 83, 81, 79, 74, 0],
  [76, 79, 81, 84, 83, 81, 79, 0], [77, 0, 81, 84, 81, 79, 77, 0],
  [74, 77, 81, 84, 81, 77, 74, 0], [79, 83, 81, 79, 77, 74, 76, 0],
];
const bass = [48, 45, 50, 43, 48, 41, 50, 43];

export function createMusicBuffer(audio: AudioContext) {
  const sampleRate = 22050;
  const beat = .5;
  const buffer = audio.createBuffer(1, sampleRate * beat * 4 * melody.length, sampleRate);
  const samples = buffer.getChannelData(0);
  function note(midi: number, start: number, duration: number, volume: number) {
    const offset = Math.round(start * sampleRate);
    const length = Math.round(duration * sampleRate);
    const angular = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / sampleRate;
    for (let i = 0; i < length; i++) {
      const progress = i / length;
      const envelope = Math.min(i / 100, 1) * (1 - progress) ** 2;
      const phase = angular * i;
      samples[offset + i] += volume * envelope * (Math.sin(phase) + .25 * Math.sin(phase * 3));
    }
  }
  melody.forEach((bar, index) => {
    const start = index * beat * 4;
    bar.forEach((pitch, step) => { if (pitch) note(pitch, start + step * beat / 2, .24, .48); });
    [0, 1, 2, 3].forEach(step => note(bass[index] + (step % 2 ? 7 : 0), start + step * beat, .36, .32));
  });
  return buffer;
}
