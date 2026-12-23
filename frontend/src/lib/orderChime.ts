// The new-order sound, generated so there is no audio file to load.

const NOTE_FREQUENCIES_HZ = [880, 1175, 880, 1175];
const NOTE_SECONDS = 0.22;
const VOLUME = 0.6;
const SILENCE = 0.0001;

let audioContext: AudioContext | null = null;

// Browsers only allow sound after a tap or click, so call this from one.
export function unlockChime(): void {
  try {
    audioContext ??= new AudioContext();
    void audioContext.resume().catch(() => {});
  } catch {
    // No Web Audio: the board still works, silently.
  }
}

export function playChime(): void {
  if (!audioContext) return;
  // iOS suspends audio after a call or when another app takes over.
  void audioContext.resume().catch(() => {});
  const startTime = audioContext.currentTime;
  for (const [index, frequency] of NOTE_FREQUENCIES_HZ.entries()) {
    const noteStart = startTime + index * NOTE_SECONDS;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(VOLUME, noteStart);
    gain.gain.exponentialRampToValueAtTime(SILENCE, noteStart + NOTE_SECONDS);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(noteStart);
    oscillator.stop(noteStart + NOTE_SECONDS);
  }
}
