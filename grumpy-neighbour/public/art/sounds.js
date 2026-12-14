// Sounds the game makes itself: computed once, no file and no other origin.
const RATE = 22050;

// One struck bell: a fundamental with the bright, slightly sour partials of a chime, each dying faster.
function strike(data, at, hz, seconds) {
  const partials = [[1, 1, 3.2], [2.0, 0.45, 4.5], [2.76, 0.3, 6], [5.4, 0.14, 9]];
  const from = Math.floor(at * RATE);
  const length = Math.min(data.length - from, Math.floor(seconds * RATE));
  for (let i = 0; i < length; i++) {
    const t = i / RATE;
    let value = 0;
    for (const [ratio, gain, decay] of partials) value += gain * Math.sin(2 * Math.PI * hz * ratio * t) * Math.exp(-decay * t);
    data[from + i] += value * Math.min(1, t * 400) * 0.3;
  }
}

// Ding-dong: two bells a major third apart, the second lower.
export function doorbell() {
  if (typeof AudioBuffer !== "function") return null;
  const buffer = new AudioBuffer({ length: Math.floor(RATE * 1.7), sampleRate: RATE, numberOfChannels: 1 });
  const data = buffer.getChannelData(0);
  strike(data, 0, 659.25, 1.2);
  strike(data, 0.42, 523.25, 1.25);
  return buffer;
}
