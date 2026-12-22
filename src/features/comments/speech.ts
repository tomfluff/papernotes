// Read aloud: one comment at a time, with play / pause and stop in its card header.
import { announce, setState, state } from '@/app/store';
import { settingsNow } from '@/app/settings';

const synth = () => globalThis.speechSynthesis as SpeechSynthesis | undefined;
let utterance: SpeechSynthesisUtterance | null = null;

export const voiceFor = () => synth()?.getVoices().find((v) => v.voiceURI === settingsNow().voice) ?? null;

// Chrome quirks: it can drop an utterance queued in the same moment as cancel(), and it can stay
// paused after cancel(). So cancel only when busy, wait a moment after it, and resume only when paused.
export function speakNow(u: SpeechSynthesisUtterance) {
  const s = synth();
  if (!s) return;
  const busy = s.speaking || s.pending;
  if (busy) s.cancel();
  if (s.paused) s.resume();
  if (busy) setTimeout(() => s.speak(u), 100);
  else s.speak(u);
}

export function stopSpeech() {
  if (!state().speech) return;
  utterance = null;
  setState({ speech: null });
  const s = synth();
  s?.cancel();
  if (s?.paused) s.resume();
}

/** Play, or pause and resume when this comment is already playing. */
export function playOrPause(id: string, text: string) {
  const s = synth();
  if (!s) return announce('This browser cannot read aloud.');
  const now = state().speech;
  if (now?.id === id) {
    if (now.paused) s.resume(); else s.pause();
    return setState({ speech: { id, paused: !now.paused } });
  }
  stopSpeech();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = settingsNow().speechRate;
  u.voice = voiceFor();
  u.onend = () => { if (utterance === u) { utterance = null; setState({ speech: null }); } };
  u.onerror = (e) => {
    if (utterance !== u || e.error === 'interrupted' || e.error === 'canceled') return;
    utterance = null;
    setState({ speech: null });
    announce(`Read aloud stopped: ${e.error}. Try another voice in Settings.`);
  };
  utterance = u;
  setState({ speech: { id, paused: false } });
  speakNow(u);
}

export function tryVoice() {
  stopSpeech();
  const u = new SpeechSynthesisUtterance('This is how comments will sound when read aloud.');
  u.rate = settingsNow().speechRate;
  u.voice = voiceFor();
  speakNow(u);
}
