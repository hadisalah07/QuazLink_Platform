import fs from 'fs';

export type MusicMood =
  | 'warm'
  | 'luxury'
  | 'tech'
  | 'upbeat'
  | 'lofi'
  | 'piano'
  | 'oriental';

const SAMPLE_RATE = 44100;
const CHANNELS = 2;

interface MoodVariant {
  chords: number[][];
  shimmer: number[];
  pulseHz: number;
  volume: number;
  shimmerGain: number;
}

const MOOD_VARIANTS: Record<MusicMood, MoodVariant[]> = {
  // Homeware, glassware, kitchenware, cozy lifestyle
  warm: [
    {
      chords: [[261.63, 329.63, 392.0, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 329.63], [196.0, 246.94, 293.66, 392.0]],
      shimmer: [523.25, 659.25, 783.99, 659.25],
      pulseHz: 0.35, volume: 0.14, shimmerGain: 0.045,
    },
    {
      chords: [[293.66, 369.99, 440.0, 554.37], [246.94, 293.66, 369.99, 440.0], [196.0, 246.94, 293.66, 369.99], [220.0, 277.18, 329.63, 440.0]],
      shimmer: [587.33, 739.99, 880.0, 739.99],
      pulseHz: 0.42, volume: 0.135, shimmerGain: 0.04,
    },
    {
      chords: [[233.08, 293.66, 349.23, 440.0], [196.0, 233.08, 293.66, 349.23], [155.56, 196.0, 233.08, 293.66], [174.61, 220.0, 261.63, 349.23]],
      shimmer: [466.16, 587.33, 698.46, 587.33],
      pulseHz: 0.3, volume: 0.145, shimmerGain: 0.042,
    },
  ],
  // Perfume, jewelry, watches, fashion
  luxury: [
    {
      chords: [[220.0, 261.63, 329.63, 493.88], [174.61, 220.0, 261.63, 392.0], [146.83, 220.0, 261.63, 329.63], [164.81, 207.65, 246.94, 329.63]],
      shimmer: [659.25, 783.99, 987.77, 880.0],
      pulseHz: 0.25, volume: 0.12, shimmerGain: 0.05,
    },
    {
      chords: [[196.0, 233.08, 293.66, 440.0], [155.56, 196.0, 233.08, 349.23], [130.81, 196.0, 233.08, 293.66], [146.83, 185.0, 220.0, 293.66]],
      shimmer: [587.33, 698.46, 880.0, 783.99],
      pulseHz: 0.2, volume: 0.125, shimmerGain: 0.048,
    },
    {
      chords: [[246.94, 293.66, 369.99, 554.37], [196.0, 246.94, 293.66, 440.0], [164.81, 246.94, 293.66, 369.99], [185.0, 233.08, 277.18, 369.99]],
      shimmer: [739.99, 880.0, 1108.73, 987.77],
      pulseHz: 0.28, volume: 0.115, shimmerGain: 0.052,
    },
  ],
  // Electronics, gadgets, tools, modern
  tech: [
    {
      chords: [[196.0, 293.66, 392.0, 440.0], [164.81, 246.94, 329.63, 392.0], [130.81, 196.0, 261.63, 329.63], [146.83, 220.0, 293.66, 369.99]],
      shimmer: [587.33, 659.25, 880.0, 783.99],
      pulseHz: 0.65, volume: 0.13, shimmerGain: 0.04,
    },
    {
      chords: [[220.0, 329.63, 440.0, 493.88], [174.61, 261.63, 349.23, 392.0], [196.0, 293.66, 392.0, 440.0], [164.81, 246.94, 329.63, 392.0]],
      shimmer: [659.25, 783.99, 987.77, 783.99],
      pulseHz: 0.85, volume: 0.125, shimmerGain: 0.045,
    },
  ],
  // Flash deals, offers, sports, kids
  upbeat: [
    {
      chords: [[261.63, 329.63, 392.0, 523.25], [196.0, 246.94, 293.66, 493.88], [220.0, 261.63, 329.63, 440.0], [174.61, 220.0, 261.63, 349.23]],
      shimmer: [523.25, 659.25, 783.99, 1046.5],
      pulseHz: 1.0, volume: 0.13, shimmerGain: 0.055,
    },
    {
      chords: [[293.66, 369.99, 440.0, 587.33], [220.0, 277.18, 329.63, 554.37], [246.94, 293.66, 369.99, 493.88], [196.0, 246.94, 293.66, 392.0]],
      shimmer: [587.33, 739.99, 880.0, 1174.66],
      pulseHz: 1.15, volume: 0.135, shimmerGain: 0.05,
    },
  ],
  // Chill Lo-Fi (coffee mugs, candles, gifts, relaxed lifestyle)
  lofi: [
    {
      chords: [[174.61, 220.0, 261.63, 329.63], [164.81, 196.0, 246.94, 293.66], [146.83, 174.61, 220.0, 261.63], [130.81, 164.81, 196.0, 246.94]],
      shimmer: [440.0, 523.25, 493.88, 392.0],
      pulseHz: 0.22, volume: 0.145, shimmerGain: 0.032,
    },
    {
      chords: [[220.0, 261.63, 329.63, 392.0], [196.0, 246.94, 293.66, 349.23], [174.61, 220.0, 261.63, 329.63], [164.81, 196.0, 246.94, 329.63]],
      shimmer: [523.25, 440.0, 392.0, 493.88],
      pulseHz: 0.18, volume: 0.14, shimmerGain: 0.03,
    },
  ],
  // Elegant Soft Piano (minimal, premium, calm)
  piano: [
    {
      chords: [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]],
      shimmer: [523.25, 659.25, 783.99, 987.77],
      pulseHz: 0.15, volume: 0.11, shimmerGain: 0.075,
    },
    {
      chords: [[246.94, 293.66, 369.99], [196.0, 246.94, 293.66], [146.83, 220.0, 293.66], [164.81, 246.94, 329.63]],
      shimmer: [493.88, 587.33, 739.99, 880.0],
      pulseHz: 0.14, volume: 0.11, shimmerGain: 0.07,
    },
  ],
  // Soft Oriental / Hijaz-inspired ambient (oud, incense, decor, heritage)
  oriental: [
    {
      chords: [[146.83, 220.0, 293.66], [155.56, 220.0, 293.66], [185.0, 220.0, 293.66], [146.83, 220.0, 293.66]],
      shimmer: [587.33, 622.25, 739.99, 587.33],
      pulseHz: 0.25, volume: 0.13, shimmerGain: 0.052,
    },
    {
      chords: [[164.81, 246.94, 329.63], [174.61, 246.94, 329.63], [207.65, 246.94, 329.63], [164.81, 246.94, 329.63]],
      shimmer: [659.25, 698.46, 830.61, 659.25],
      pulseHz: 0.22, volume: 0.13, shimmerGain: 0.05,
    },
  ],
};

export function inferMusicMood(text: string, requestedMood?: string): MusicMood {
  const m = String(requestedMood || '').toLowerCase().trim();
  if (
    m === 'warm' ||
    m === 'luxury' ||
    m === 'tech' ||
    m === 'upbeat' ||
    m === 'lofi' ||
    m === 'piano' ||
    m === 'oriental'
  ) {
    return m;
  }

  const hay = String(text || '').toLowerCase();
  if (/عطر|برفان|ساع|ذهب|فض|اكسسوار|ميك|جلد|فستان|perfume|watch|luxury|gold|silver|fashion/.test(hay)) {
    return 'luxury';
  }
  if (/شرقي|عود|بخور|تراث|رمضان|فانوس|عربي|arab|oriental|oud|brass/.test(hay)) {
    return 'oriental';
  }
  if (/قهوة|مج|كوب|شاي|شمعة|كوزي|هدايا|coffee|mug|cup|cozy|candle/.test(hay)) {
    return 'lofi';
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
 * Generates a unique, calm, royalty-free 10-second stereo ambient music WAV file.
 * Picks a random chord progression variant + subtle tempo/transpose variation each run
 * so repeated Reels in the same mood each have their own distinct vibe.
 */
export function generateAmbientTrackWav(outPath: string, mood: MusicMood, durationSec = 10): void {
  const variants = MOOD_VARIANTS[mood] || MOOD_VARIANTS.warm;
  const variant = variants[Math.floor(Math.random() * variants.length)];
  // Subtle +/- 4% pitch/detune shift & tempo variation for fresh sound per video
  const pitchShift = 0.96 + Math.random() * 0.08;
  const pulseHz = variant.pulseHz * (0.85 + Math.random() * 0.3);
  const reverseShimmer = Math.random() > 0.5;
  const shimmerSeq = reverseShimmer ? [...variant.shimmer].reverse() : variant.shimmer;

  const numSamples = Math.floor(SAMPLE_RATE * durationSec);
  const dataSize = numSamples * CHANNELS * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(CHANNELS, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * CHANNELS * 2, 28);
  buf.writeUInt16LE(CHANNELS * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  const chordLen = durationSec / variant.chords.length;

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const fadeIn = Math.min(1, t / 0.7);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 1.3));
    const masterEnv = fadeIn * fadeOut;

    const chordIdx = Math.min(variant.chords.length - 1, Math.floor(t / chordLen));
    const localT = t - chordIdx * chordLen;
    const chord = variant.chords[chordIdx];

    const cIn = Math.min(1, localT / 0.45);
    const cOut = Math.min(1, Math.max(0, (chordLen - localT) / 0.45));
    const chordEnv = cIn * cOut;
    const breath = 0.86 + 0.14 * Math.sin(2 * Math.PI * pulseHz * t);

    let left = 0;
    let right = 0;
    for (let n = 0; n < chord.length; n++) {
      const f = chord[n] * pitchShift;
      const wL = Math.sin(2 * Math.PI * f * t) * 0.72 + Math.sin(2 * Math.PI * f * 2 * t) * 0.12;
      const wR = Math.sin(2 * Math.PI * (f * 1.0018) * t) * 0.72 + Math.sin(2 * Math.PI * f * 2 * t) * 0.12;
      const pan = 0.35 + (n / Math.max(1, chord.length - 1)) * 0.3;
      left += wL * (1 - pan * 0.35);
      right += wR * (0.65 + pan * 0.35);
    }
    left = (left / chord.length) * chordEnv * breath * variant.volume;
    right = (right / chord.length) * chordEnv * breath * variant.volume;

    const bellFreq = shimmerSeq[chordIdx % shimmerSeq.length] * pitchShift;
    const decay = mood === 'piano' ? 1.8 : 2.5;
    const bellEnv = Math.exp(-localT * decay) * Math.min(1, localT / 0.025);
    const bell = Math.sin(2 * Math.PI * bellFreq * t) * bellEnv * variant.shimmerGain;
    left += bell * 0.9;
    right += bell * 1.0;

    const sL = Math.max(-0.92, Math.min(0.92, left * masterEnv));
    const sR = Math.max(-0.92, Math.min(0.92, right * masterEnv));

    const offset = 44 + i * 4;
    buf.writeInt16LE(Math.round(sL * 32767), offset);
    buf.writeInt16LE(Math.round(sR * 32767), offset + 2);
  }

  fs.writeFileSync(outPath, buf);
}
