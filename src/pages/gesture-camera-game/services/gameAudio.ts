const beatSeconds = 60 / 116;

export function createGameAudio() {
  const context = new AudioContext();
  const music = context.createGain();
  music.gain.value = 0.34;
  music.connect(context.destination);
  let loop: AudioBufferSourceNode | undefined;
  let rhythm: AudioBuffer | undefined;

  return {
    start() {
      if (loop) return;
      void context.resume().catch(() => undefined);
      rhythm ??= createRhythm(context);
      loop = context.createBufferSource();
      loop.buffer = rhythm;
      loop.loop = true;
      loop.connect(music);
      loop.start();
    },
    stop() {
      loop?.stop();
      loop?.disconnect();
      loop = undefined;
    },
    hit(groupComplete: boolean) {
      const now = context.currentTime;
      tone(context, now, 880, 0.075, 0.14);
      if (groupComplete) {
        [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
          tone(context, now + 0.085 + index * 0.075, frequency, 0.16, 0.14);
        });
      }
    },
    close() {
      void context.close().catch(() => undefined);
    },
  };
}

function tone(context: AudioContext, at: number, frequency: number, duration: number, volume: number) {
  const osc = context.createOscillator();
  const envelope = context.createGain();
  osc.type = 'triangle';
  osc.frequency.value = frequency;
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(volume, at + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.001, at + duration);
  osc.connect(envelope);
  envelope.connect(context.destination);
  osc.start(at);
  osc.stop(at + duration);
  osc.onended = () => {
    osc.disconnect();
    envelope.disconnect();
  };
}

function createRhythm(context: AudioContext) {
  const beats = 8;
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * beatSeconds * beats), context.sampleRate);
  const samples = buffer.getChannelData(0);
  const bass = [110, 110, 130.81, 98, 110, 146.83, 130.81, 98];
  for (let i = 0; i < samples.length; i++) {
    const position = i * beats / samples.length;
    const beat = Math.floor(position);
    const elapsed = (position - beat) * beatSeconds;
    const halfBeatElapsed = (position * 2 % 1) * beatSeconds / 2;
    const kick = Math.sin(2 * Math.PI * (48 * elapsed + 2.1 * (1 - Math.exp(-40 * elapsed))))
      * Math.exp(-26 * elapsed) * 0.56;
    const click = (Math.random() * 2 - 1) * Math.exp(-115 * halfBeatElapsed) * (beat % 2 ? 0.25 : 0.14);
    const note = Math.sin(2 * Math.PI * bass[beat] * elapsed) * Math.exp(-10 * elapsed) * 0.2;
    const fade = Math.min(1, i / 80, (samples.length - i - 1) / 80);
    samples[i] = (kick + click + note) * fade;
  }
  return buffer;
}
