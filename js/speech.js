/**
 * ENchant — Speech Module
 * Web Speech API: voice recognition + text-to-speech
 * Fallback to Groq Whisper for better accuracy
 */

// ─── Text-to-Speech ───────────────────────────────────────────────────────────

let _ttsVoice = null;
let _currentUtterance = null;

export function initTTS() {
  // Wait for voices to load
  if (speechSynthesis.getVoices().length > 0) {
    selectBestVoice();
  } else {
    speechSynthesis.onvoiceschanged = selectBestVoice;
  }
}

function selectBestVoice() {
  const voices = speechSynthesis.getVoices();
  // Prefer Indian English voices, fall back to any English
  _ttsVoice = voices.find(v => v.lang === 'en-IN')
    || voices.find(v => v.lang.startsWith('en-') && v.name.includes('Female'))
    || voices.find(v => v.lang.startsWith('en'))
    || voices[0];
}

export function speak(text, onStart, onEnd) {
  if (!('speechSynthesis' in window)) return;
  stopSpeaking();

  // Strip Telugu script for TTS (speak only English parts)
  const englishText = extractEnglishForSpeech(text);
  if (!englishText.trim()) return;

  _currentUtterance = new SpeechSynthesisUtterance(englishText);
  _currentUtterance.voice = _ttsVoice;
  _currentUtterance.rate = 0.85; // Slightly slower for learner
  _currentUtterance.pitch = 1.1;
  _currentUtterance.volume = 1;
  _currentUtterance.lang = 'en-IN';

  if (onStart) _currentUtterance.onstart = onStart;
  if (onEnd) _currentUtterance.onend = onEnd;
  _currentUtterance.onerror = () => { if (onEnd) onEnd(); };

  speechSynthesis.speak(_currentUtterance);
}

export function speakTelugu(text) {
  if (!('speechSynthesis' in window)) return;
  stopSpeaking();

  const utterance = new SpeechSynthesisUtterance(text);
  const teluguVoice = speechSynthesis.getVoices().find(v => v.lang === 'te-IN');
  if (teluguVoice) utterance.voice = teluguVoice;
  utterance.lang = 'te-IN';
  utterance.rate = 0.9;
  speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if (speechSynthesis.speaking) speechSynthesis.cancel();
  _currentUtterance = null;
}

export function isSpeaking() {
  return speechSynthesis.speaking;
}

function extractEnglishForSpeech(text) {
  // If bridge mode format "తెలుగు: xxx | English: yyy", extract English part
  const englishMatch = text.match(/English:\s*(.+?)(?:\n|$)/i);
  if (englishMatch) return englishMatch[1];
  // Remove Telugu script characters but keep everything else
  return text.replace(/[\u0C00-\u0C7F]/g, '').replace(/\s+/g, ' ').trim();
}

// ─── Voice Recording (for Whisper fallback) ───────────────────────────────────

let _mediaRecorder = null;
let _audioChunks = [];

export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  _audioChunks = [];
  _mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
  _mediaRecorder.ondataavailable = e => {
    if (e.data.size > 0) _audioChunks.push(e.data);
  };
  _mediaRecorder.start(250); // collect chunks every 250ms
}

export function stopRecording() {
  return new Promise((resolve) => {
    if (!_mediaRecorder) return resolve(null);
    _mediaRecorder.onstop = () => {
      const blob = new Blob(_audioChunks, { type: 'audio/webm' });
      // Stop all tracks
      _mediaRecorder.stream.getTracks().forEach(t => t.stop());
      resolve(blob);
    };
    _mediaRecorder.stop();
  });
}

// ─── Web Speech Recognition ───────────────────────────────────────────────────

export function startSpeechRecognition(onResult, onError) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    onError('Speech recognition not supported. Using microphone recording instead.');
    return null;
  }

  const recognition = new SR();
  recognition.lang = 'en-IN';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 3;

  recognition.onresult = e => {
    const transcript = Array.from(e.results)
      .map(r => r[0].transcript)
      .join('');
    const isFinal = e.results[e.results.length - 1].isFinal;
    onResult(transcript, isFinal);
  };

  recognition.onerror = e => onError(e.error);
  recognition.start();
  return recognition;
}

// ─── Audio waveform analysis (for avatar mouth animation) ────────────────────

let _audioContext = null;
let _analyser = null;
let _animFrame = null;

export async function startAudioAnalysis(onAmplitude) {
  try {
    _audioContext = new (window.AudioContext || window.webkitAudioContext)();
    _analyser = _audioContext.createAnalyser();
    _analyser.fftSize = 256;

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const source = _audioContext.createMediaStreamSource(stream);
    source.connect(_analyser);

    const dataArray = new Uint8Array(_analyser.frequencyBinCount);

    const tick = () => {
      _analyser.getByteFrequencyData(dataArray);
      const avg = dataArray.slice(0, 30).reduce((a, b) => a + b, 0) / 30;
      onAmplitude(avg / 255); // 0-1 normalized
      _animFrame = requestAnimationFrame(tick);
    };
    tick();
    return stream;
  } catch { return null; }
}

export function stopAudioAnalysis() {
  if (_animFrame) cancelAnimationFrame(_animFrame);
  if (_audioContext) _audioContext.close();
  _audioContext = null;
  _analyser = null;
}

// ─── TTS amplitude simulation (for avatar when AI speaks) ────────────────────

export function simulateSpeechAmplitude(onAmplitude, onDone) {
  let t = 0;
  const interval = setInterval(() => {
    // Simulate natural speech rhythm
    const amplitude = Math.sin(t * 8) * 0.4 + Math.sin(t * 13) * 0.2 + 0.3;
    onAmplitude(Math.max(0, Math.min(1, amplitude)));
    t += 0.05;
    if (!isSpeaking()) {
      clearInterval(interval);
      onAmplitude(0);
      if (onDone) onDone();
    }
  }, 50);
  return interval;
}
