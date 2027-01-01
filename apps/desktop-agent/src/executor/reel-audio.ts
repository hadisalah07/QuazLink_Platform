import fs from 'fs';

export type MusicMood = 'warm' | 'luxury' | 'tech' | 'upbeat';

const SAMPLE_RATE = 44100;
const CHANNELS = 2;

const MOOD_PROFILES: Record<
  MusicMood,
  {
    chords: number[][]; // 4 soft chords (Hz)
    shimmer: number[];
    volume: number;
    shimmerGain: number;
    pulseHz: number;
  }
> = {
  // Homeware, glassware, kitchenware, gifts, cozy lifestyle
  warm: {
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
    ],
    shimmer: [523.25, 659.25, 783.99, 659.25],
    volume: 0.14,
    shimmerGain: 0.045,
    pulseHz: 0.35,
  },
  // Perfume, jewelry, watches, fashion, elegance
  luxury: {
    chords: [
      [220.0, 261.63, 329.63, 493.88], // Am9
      [174.61, 220.0, 261.63, 392.0], // Fmaj9
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [164.81, 207.65, 246.94, 329.63], // E7
    ],
    shimmer: [659.25, 783.99, 987.77, 880.0],
    volume: 0.12,
    shimmerGain: 0.05,
    pulseHz: 0.25,
  },
  // Electronics, gadgets, tools, modern accessories
  tech: {
    chords: [
      [196.0, 293.66, 392.0, 440.0], // Gsus2
      [164.81, 246.94, 329.63, 392.0], // Em7
      [130.81, 196.0, 261.63, 329.63], // Cmaj7
      [146.83, 220.0, 293.66, 369.99], // Dmaj7
    ],
    shimmer: [587.33, 659.25, 880.0, 783.99],
    volume: 0.13,
    shimmerGain: 0.04,
    pulseHz: 0.6,
  },
  // Flash deals, offers, sports, kids, colorful items
  upbeat: {
    chords: [
      [261.63, 329.63, 392.0, 523.25], // C
      [196.0, 246.94, 293.66, 493.88], // G
      [220.0, 261.63, 329.63, 440.0], // Am
      [174.61, 220.0, 261.63, 349.23], // F
    ],
    shimmer: [523.25, 659.25, 783.99, 1046.5],
    volume: 0.13,
    shimmerGain: 0.055,
    pulseHz: 1.0,
  },
};

export function inferMusicMood(text: string, requestedMood?: string): MusicMood {
  const m = String(requestedMood || '').toLowerCase().trim();
  if (m === 'warm' || m === 'luxury' || m === 'tech' || m === 'upbeat') {
    return m;
  }

  const hay = String(text || '').toLowerCase();
  if (/عطر|برفان|ساع|ذهب|فض|اكسسوار|ميك|جلد|فستان|perfume|watch|luxury|gold|silver|fashion/.test(hay)) {
    return 'luxury';
  }
  if (/موبايل|سماعة|شاحن|لابتوب|كمبيوتر|ذكي|تكنولوجي|tech|gadget|usb|bluetooth|smart|led/.test(hay)) {
    return 'tech';
  }
  if (/خصم|تخفيض|فلاش|عرض|مفاج|العاب|ألعاب|رياض|kids|sport|flash|sale/.test(hay)) {
    return 'upbeat';
  }
  return 'warm';
}

/**
 * Generates a calm, royalty-free 10-second stereo ambient music WAV file
 * tailored to the product mood. Zero bundled MP3s, zero copyright risk.
 */
export function generateAmbientTrackWav(outPath: string, mood: MusicMood, durationSec = 10): void {
  const profile = MOOD_PROFILES[mood] || MOOD_PROFILES.warm;
  const numSamples = Math.floor(SAMPLE_RATE * durationSec);
  const dataSize = numSamples * CHANNELS * 2;
  const buf = Buffer.alloc(44 + dataSize);

  // Standard PCM WAV header
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(CHANNELS, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * CHANNELS * 2, 28);
  buf.writeUInt16LE(CHANNELS * 2, 32);
  buf.writeUInt16LE(16, 34); // 16-bit
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  const chordLen = durationSec / profile.chords.length;

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;

    // Smooth global fade-in (0.7s) and fade-out (1.3s)
    const fadeIn = Math.min(1, t / 0.7);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 1.3));
    const masterEnv = fadeIn * fadeOut;

    const chordIdx = Math.min(profile.chords.length - 1, Math.floor(t / chordLen));
    const localT = t - chordIdx * chordLen;
    const chord = profile.chords[chordIdx];

    // Cross-fade envelope per chord for seamless ambient flow
    const cIn = Math.min(1, localT / 0.45);
    const cOut = Math.min(1, Math.max(0, (chordLen - localT) / 0.45));
    const chordEnv = cIn * cOut;

    // Gentle breathing modulation
    const breath = 0.86 + 0.14 * Math.sin(2 * Math.PI * profile.pulseHz * t);

    let left = 0;
    let right = 0;

    for (let n = 0; n < chord.length; n++) {
      const f = chord[n];
      // Slight stereo detune creates warm wide studio pad
      const wL = Math.sin(2 * Math.PI * f * t) * 0.72 + Math.sin(2 * Math.PI * f * 2 * t) * 0.12;
      const wR = Math.sin(2 * Math.PI * (f * 1.0018) * t) * 0.72 + Math.sin(2 * Math.PI * f * 2 * t) * 0.12;
      const pan = 0.35 + (n / Math.max(1, chord.length - 1)) * 0.3;
      left += wL * (1 - pan * 0.35);
      right += wR * (0.65 + pan * 0.35);
    }
    left = (left / chord.length) * chordEnv * breath * profile.volume;
    right = (right / chord.length) * chordEnv * breath * profile.volume;

    // Soft glass/bell shimmer accent once per chord
    const bellFreq = profile.shimmer[chordIdx % profile.shimmer.length];
    const bellEnv = Math.exp(-localT * 2.4) * Math.min(1, localT / 0.03);
    const bell = Math.sin(2 * Math.PI * bellFreq * t) * bellEnv * profile.shimmerGain;
    left += bell * 0.9;
    right += bell * 1.0;

    // Soft gentle limiter
    const sL = Math.max(-0.92, Math.min(0.92, left * masterEnv));
    const sR = Math.max(-0.92, Math.min(0.92, right * masterEnv));

    const offset = 44 + i * 4;
    buf.writeInt16LE(Math.round(sL * 32767), offset);
    buf.writeInt16LE(Math.round(sR * 32767), offset + 2);
  }

  fs.writeFileSync(outPath, buf);
}
