import { AmbientSoundMode } from '../types';

let audioCtx: AudioContext | null = null;
let noiseSource: AudioBufferSourceNode | null = null;
let masterGain: GainNode | null = null;

function createNoiseBuffer(ctx: AudioContext, mode: 'rain' | 'brown'): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (mode === 'brown') {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 2.8;
    }
  } else {
    // Soft pink-ish rain texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 0.7;
    }
  }

  return buffer;
}

export function stopAmbientSound(): void {
  try {
    if (masterGain && audioCtx) {
      masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.08);
    }
    const srcToStop = noiseSource;
    noiseSource = null;
    if (srcToStop) {
      window.setTimeout(() => {
        try {
          srcToStop.stop();
          srcToStop.disconnect();
        } catch {
          // Already stopped
        }
      }, 220);
    }
  } catch {
    // Ignore audio context cleanup errors
  }
}

export function setAmbientSound(mode: AmbientSoundMode): void {
  stopAmbientSound();
  if (mode === 'off') return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }

    const src = audioCtx.createBufferSource();
    src.buffer = createNoiseBuffer(audioCtx, mode);
    src.loop = true;

    const filter = audioCtx.createBiquadFilter();
    if (mode === 'brown') {
      filter.type = 'lowpass';
      filter.frequency.value = 340;
    } else {
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 0.65;
    }

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    gain.gain.setTargetAtTime(mode === 'brown' ? 0.14 : 0.08, audioCtx.currentTime, 0.35);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    src.start();

    noiseSource = src;
    masterGain = gain;
  } catch {
    // Ignore autoplay/device audio errors gracefully
  }
}
