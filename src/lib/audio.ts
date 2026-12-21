import { getSettings } from './settings';

let ctx: AudioContext | null = null;
const ac = () => (ctx ??= new AudioContext());

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.12) {
  const a = ac();
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime + start);
  g.gain.setValueAtTime(0, a.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.05);
}

const enabled = () => getSettings().sounds;

export const sfx = {
  pop() {
    if (!enabled()) return;
    tone(880, 0, 0.09, 'triangle', 0.1);
    tone(1320, 0.05, 0.12, 'sine', 0.08);
  },
  success() {
    if (!enabled()) return;
    [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.25, 'triangle', 0.09));
  },
  levelUp() {
    if (!enabled()) return;
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.35, 'triangle', 0.1));
  },
  chime() {
    if (!enabled()) return;
    [784, 988, 1175].forEach((f, i) => tone(f, i * 0.18, 0.8, 'sine', 0.1));
  },
  tick() {
    if (!enabled()) return;
    tone(1200, 0, 0.03, 'square', 0.03);
  },
};

// ---------- Ambient soundscapes, generated live (no audio files) ----------
export type Ambient = 'off' | 'rain' | 'brown' | 'pink' | 'white' | 'ocean' | 'fire';
let ambient: { stop: () => void } | null = null;

function noiseBuffer(kind: 'white' | 'pink' | 'brown') {
  const a = ac();
  const len = a.sampleRate * 4;
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w * 0.4;
    else if (kind === 'brown') {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    } else {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09;
      b6 = w * 0.115926;
    }
  }
  return buf;
}

export function playAmbient(kind: Ambient, volume = 0.5) {
  ambient?.stop();
  ambient = null;
  if (kind === 'off') return;
  const a = ac();
  void a.resume();
  const master = a.createGain();
  master.gain.value = volume;
  master.connect(a.destination);
  _setAmbientGain(master);
  const src = a.createBufferSource();
  src.loop = true;
  const timers: number[] = [];
  const nodes: AudioNode[] = [src, master];

  if (kind === 'rain') {
    src.buffer = noiseBuffer('pink');
    const hp = a.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 600;
    src.connect(hp).connect(master);
    // droplets
    const drop = () => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.frequency.value = 2000 + Math.random() * 3000;
      g.gain.setValueAtTime(0.015 + Math.random() * 0.02, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.04);
      o.connect(g).connect(master);
      o.start();
      o.stop(a.currentTime + 0.05);
      timers.push(window.setTimeout(drop, 20 + Math.random() * 120));
    };
    drop();
  } else if (kind === 'ocean') {
    src.buffer = noiseBuffer('brown');
    const g = a.createGain();
    const lfo = a.createOscillator();
    const lfoGain = a.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 0.45;
    g.gain.value = 0.55;
    lfo.connect(lfoGain).connect(g.gain);
    lfo.start();
    src.connect(g).connect(master);
    nodes.push(lfo);
  } else if (kind === 'fire') {
    src.buffer = noiseBuffer('brown');
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    src.connect(lp).connect(master);
    const crackle = () => {
      const b = a.createBufferSource();
      b.buffer = noiseBuffer('white');
      const g = a.createGain();
      g.gain.setValueAtTime(0.2 + Math.random() * 0.4, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.03);
      b.connect(g).connect(master);
      b.start();
      b.stop(a.currentTime + 0.04);
      timers.push(window.setTimeout(crackle, 60 + Math.random() * 600));
    };
    crackle();
  } else {
    src.buffer = noiseBuffer(kind);
    src.connect(master);
  }
  src.start();
  ambient = {
    stop() {
      timers.forEach(clearTimeout);
      nodes.forEach((n) => {
        try {
          (n as AudioScheduledSourceNode).stop?.();
        } catch {
          /* already stopped */
        }
        n.disconnect();
      });
    },
  };
}

export function setAmbientVolume(v: number) {
  ambientGain?.gain.setTargetAtTime(v, ac().currentTime, 0.1);
}
let ambientGain: GainNode | null = null;
export const _setAmbientGain = (g: GainNode | null) => (ambientGain = g);
