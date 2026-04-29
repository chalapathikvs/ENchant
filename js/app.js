/**
 * ENchant — Main App Controller
 * Handles routing, state, all page interactions
 */

import {
  initStorage, isStorageSetup, markStorageSetup, verifyPin,
  saveAvatar, getAvatar, saveApiKeys, getApiKeys,
  saveProgress, getProgress, saveConversation, getConversation,
  exportBackup, lockStorage
} from './storage.js';

import { setGroqKey, streamChat, transcribeAudio, getPronunciationFeedback, getWordOfTheDay } from './groq.js';
import { setGeminiKey, translateToEnglish, explainInTelugu, askWithWebSearch, getLessonContent, getDailyTip, correctGrammar } from './gemini.js';
import { initTTS, speak, stopSpeaking, startRecording, stopRecording, startSpeechRecognition, simulateSpeechAmplitude } from './speech.js';
import { initAvatar, setAmplitude, setEmotion, destroyAvatar } from './avatar.js';
import { getLevel, getLevelProgress, checkNewBadges, updateStreak, addXP, BADGES, LEVELS, getEncouragementMessage } from './gamification.js';

// ─── App State ─────────────────────────────────────────────────────────────────
let appState = {
  pin: '',
  setupPin: '',
  currentPage: 'setup',
  currentNav: 'home',
  chatMode: 'bridge',
  chatTopic: 'general',
  chatMessages: [],
  progress: null,
  avatarDataUrl: null,
  phrasesData: null,
  currentPhraseCat: 'greetings',
  pronPhrases: [],
  pronIndex: 0,
  isRecording: false,
  isPronRecording: false,
  mediaRecorder: null,
  recognition: null,
  isSpeaking: false,
  wordOfDay: null,
  pendingAvatar: null,
  apiKeys: null
};

// ─── Init ──────────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  initTTS();
  registerServiceWorker();
  await loadPhrases();

  const setupDone = await isStorageSetup();
  if (setupDone) {
    showPage('unlock');
    initPinInputs('unlock-pin-inputs', unlockApp);
  } else {
    showPage('setup');
    initSetupPinInputs();
  }
});

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    // Use relative path — works with any GitHub Pages repo name
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then(reg => console.log('[ENchant] SW registered, scope:', reg.scope))
      .catch(err => console.warn('[ENchant] SW registration failed:', err));
  }
}

async function loadPhrases() {
  try {
    const res = await fetch('./data/phrases_te_en.json');
    appState.phrasesData = await res.json();
  } catch { appState.phrasesData = { categories: [] }; }
}

// ─── Page Navigation ───────────────────────────────────────────────────────────
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const el = document.getElementById(`page-${pageId}`);
  if (el) el.classList.add('active');
  appState.currentPage = pageId;
}

window.navigateTo = function(nav) {
  document.querySelectorAll('.subpage').forEach(p => p.classList.add('hidden'));
  const el = document.getElementById(`subpage-${nav}`);
  if (el) el.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const navBtn = document.querySelector(`[data-nav="${nav}"]`);
  if (navBtn) navBtn.classList.add('active');

  appState.currentNav = nav;

  // Page-specific init
  if (nav === 'home') initHomePage();
  if (nav === 'conversation') initConversationPage();
  if (nav === 'lessons') initLessonsPage();
  if (nav === 'phrasebook') initPhrasebookPage();
  if (nav === 'progress') initProgressPage();
};

// ─── PIN Input Helpers ─────────────────────────────────────────────────────────
function initPinInputs(containerId, onComplete) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const inputs = container.querySelectorAll('.pin-digit');
  inputs.forEach((input, i) => {
    input.addEventListener('input', e => {
      if (e.target.value.length === 1 && i < inputs.length - 1) {
        inputs[i + 1].focus();
      }
      if (i === inputs.length - 1 && e.target.value.length === 1) {
        onComplete && setTimeout(onComplete, 100);
      }
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !input.value && i > 0) inputs[i - 1].focus();
    });
  });
}

function getPinValue(containerId) {
  const container = document.getElementById(containerId);
  return Array.from(container.querySelectorAll('.pin-digit')).map(i => i.value).join('');
}

function initSetupPinInputs() {
  initPinInputs('pin-inputs-1', () => {
    document.querySelector('#pin-inputs-2 .pin-digit').focus();
  });
  initPinInputs('pin-inputs-2', () => {});
}

// ─── Setup Flow ────────────────────────────────────────────────────────────────
let setupStep = 1;
let pendingAvatarFile = null;

window.setupNextStep = function(direction) {
  if (direction === 1) {
    if (setupStep === 1) {
      const pin1 = getPinValue('pin-inputs-1');
      const pin2 = getPinValue('pin-inputs-2');
      if (pin1.length < 4) return showError('pin-error', 'Please enter a 4-digit PIN');
      if (pin1 !== pin2) return showError('pin-error', 'PINs do not match. Try again.');
      appState.setupPin = pin1;
      hideError('pin-error');
    }
  }

  setupStep = Math.max(1, setupStep + direction);
  [1, 2, 3].forEach(i => {
    document.getElementById(`setup-step-${i}`).classList.toggle('hidden', i !== setupStep);
    const dot = document.getElementById(`dot-${i}`);
    dot.style.width = i === setupStep ? '32px' : '8px';
    dot.style.background = i <= setupStep ? 'var(--accent-violet)' : 'var(--bg-elevated)';
  });
};

window.handleAvatarUpload = function(event) {
  const file = event.target.files[0];
  if (!file) return;
  pendingAvatarFile = file;
  const preview = document.getElementById('avatar-preview');
  const placeholder = document.getElementById('upload-placeholder');
  const url = URL.createObjectURL(file);
  preview.src = url;
  preview.classList.remove('hidden');
  placeholder.classList.add('hidden');
};

window.skipAvatar = function() { setupNextStep(1); };

window.finishSetup = async function() {
  const groqKey = document.getElementById('groq-key-input').value.trim();
  const geminiKey = document.getElementById('gemini-key-input').value.trim();

  if (!groqKey) return showError('key-error', 'Groq API key is required for the AI companion.');

  try {
    showError('key-error', '⏳ Setting up encrypted storage...');
    await initStorage(appState.setupPin);
    await markStorageSetup(appState.setupPin);

    if (pendingAvatarFile) {
      appState.avatarDataUrl = await saveAvatar(pendingAvatarFile);
    }

    await saveApiKeys(groqKey, geminiKey);
    setGroqKey(groqKey);
    if (geminiKey) setGeminiKey(geminiKey);

    appState.progress = await getProgress();
    appState.progress = updateStreak(appState.progress);
    await saveProgress(appState.progress);
    appState.pin = appState.setupPin;

    hideError('key-error');
    await launchApp();
  } catch (err) {
    showError('key-error', `Error: ${err.message}`);
  }
};

// ─── Unlock ────────────────────────────────────────────────────────────────────
window.unlockApp = async function() {
  const pin = getPinValue('unlock-pin-inputs');
  if (pin.length < 4) return;

  try {
    await initStorage(pin);
    const valid = await verifyPin(pin);
    if (!valid) {
      showError('unlock-error', 'Wrong PIN. Please try again.');
      document.querySelectorAll('#unlock-pin-inputs .pin-digit').forEach(i => { i.value = ''; });
      document.querySelector('#unlock-pin-inputs .pin-digit').focus();
      return;
    }
    appState.pin = pin;
    const keys = await getApiKeys();
    if (keys) {
      setGroqKey(keys.groq);
      if (keys.gemini) setGeminiKey(keys.gemini);
      appState.apiKeys = keys;
    }
    appState.avatarDataUrl = await getAvatar();
    appState.progress = await getProgress();
    appState.chatMessages = await getConversation();
    appState.progress = updateStreak(appState.progress);
    await saveProgress(appState.progress);
    hideError('unlock-error');
    await launchApp();
  } catch {
    showError('unlock-error', 'Incorrect PIN.');
  }
};

async function launchApp() {
  showPage('app');
  initPinInputs('unlock-pin-inputs', () => {});

  // ── Win 3: Daily streak XP bonus ─────────────────────────────────────────────
  // updateStreak already ran during unlock/setup — check if today is a new day
  const today = new Date().toDateString();
  const alreadyAwardedToday = appState.progress._streakXpDate === today;
  if (!alreadyAwardedToday && (appState.progress.streak || 0) >= 1) {
    appState.progress = addXP(appState.progress, 'daily_streak');
    appState.progress._streakXpDate = today;
    await saveProgress(appState.progress);
    // Show streak toast after a short delay so it doesn't clash with page load
    setTimeout(() => {
      const streak = appState.progress.streak;
      const msg = streak >= 7  ? `🔥 ${streak} day streak! Amazing! +30 XP` :
                  streak >= 3  ? `⚡ ${streak} day streak! Keep it up! +30 XP` :
                                 `✨ Welcome back! Streak bonus +30 XP`;
      showToast('🎯', msg, 'success');
    }, 1500);
  }

  // ── Win 4: Lock storage when app goes to background ──────────────────────────
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      lockStorage();
    }
  });
  // Also lock on page hide (PWA home-button press on Android)
  window.addEventListener('pagehide', () => lockStorage());

  navigateTo('home');
}

// ─── HOME PAGE ─────────────────────────────────────────────────────────────────
async function initHomePage() {
  const p = appState.progress;
  if (!p) return;

  // Greeting
  const enc = getEncouragementMessage(p.streak || 0, p.xp || 0);
  document.getElementById('home-greeting').textContent = 'నమస్కారం! 👋';
  document.getElementById('home-encouragement').textContent = enc.telugu;

  // Header stats
  document.getElementById('header-streak').textContent = `🔥 ${p.streak || 0}`;
  document.getElementById('header-xp').textContent = `⚡ ${p.xp || 0} XP`;

  // Level
  const level = getLevel(p.xp || 0);
  const prog = getLevelProgress(p.xp || 0);
  document.getElementById('home-level-name').textContent = level.name;
  document.getElementById('home-level-xp').textContent = `${p.xp || 0} / ${level.maxXP} XP`;
  document.getElementById('home-level-bar').style.width = `${prog}%`;

  // Mini avatar on home
  const homeCanvas = document.getElementById('home-avatar');
  initAvatar(homeCanvas, appState.avatarDataUrl);

  // Word of day
  loadWordOfDay();

  // Daily tip
  loadDailyTip();
}

async function loadWordOfDay() {
  const today = new Date().toDateString();
  if (appState.wordOfDay && appState.wordOfDay._date === today) {
    renderWordOfDay(appState.wordOfDay);
    return;
  }
  try {
    const wod = await getWordOfTheDay('workplace');
    if (wod) {
      wod._date = today;
      appState.wordOfDay = wod;
      renderWordOfDay(wod);
    }
  } catch {}
}

function renderWordOfDay(wod) {
  document.getElementById('wod-word').textContent = wod.word || '';
  document.getElementById('wod-telugu').textContent = wod.telugu_meaning || '';
  document.getElementById('wod-example').textContent = wod.example_sentence || '';
}

window.refreshWordOfDay = async function() {
  appState.wordOfDay = null;
  document.getElementById('wod-word').textContent = 'Loading...';
  await loadWordOfDay();
};

window.speakWordOfDay = function() {
  if (appState.wordOfDay) speak(appState.wordOfDay.word + '. ' + (appState.wordOfDay.example_sentence || ''));
};

async function loadDailyTip() {
  try {
    const tip = await getDailyTip();
    if (tip) {
      document.getElementById('daily-tip-english').textContent = tip.tip_english || '';
      document.getElementById('daily-tip-telugu').textContent = tip.tip_telugu || '';
    }
  } catch {
    document.getElementById('daily-tip-english').textContent = 'Practice speaking English for at least 5 minutes every day!';
  }
}

// ── Win 2: Ask Priya Anything ─────────────────────────────────────────────────
let _lastAskQuestion = '';

window.askPriya = async function() {
  const input = document.getElementById('ask-priya-input');
  const question = input.value.trim();
  if (!question) return;
  _lastAskQuestion = question;

  const answerPanel = document.getElementById('ask-priya-answer');
  const loadingEl   = document.getElementById('ask-priya-loading');
  const resultEl    = document.getElementById('ask-priya-result');
  const practiceBtn = document.getElementById('ask-priya-practice-btn');

  // Show loading state
  answerPanel.classList.remove('hidden');
  answerPanel.style.display = 'block';
  loadingEl.style.display   = 'flex';
  loadingEl.classList.remove('hidden');
  resultEl.textContent = '';
  practiceBtn.classList.add('hidden');

  try {
    const answer = await askWithWebSearch(question);
    loadingEl.style.display = 'none';

    // Render with simple English/Telugu split formatting
    resultEl.innerHTML = answer
      .replace(/^English:\s*/im, '<strong style="color:var(--text-primary)">📘 English:</strong> ')
      .replace(/\nతెలుగు:\s*/m, '<br><br><strong style="color:var(--text-telugu);font-family:var(--font-telugu)">🇮🇳 తెలుగు:</strong> ')
      .replace(/\n/g, '<br>');

    practiceBtn.classList.remove('hidden');

    // Award XP for curiosity
    appState.progress = addXP(appState.progress, 'conversation_turn');
    await saveProgress(appState.progress);
    updateHeaderStats();

  } catch (err) {
    loadingEl.style.display = 'none';
    resultEl.textContent = `Could not get answer: ${err.message}`;
  }
};

window.practiceAskInChat = function() {
  if (!_lastAskQuestion) return;
  navigateTo('conversation');
  setTimeout(() => {
    document.getElementById('chat-input').value = _lastAskQuestion;
    sendMessage();
  }, 300);
};

// ─── CONVERSATION PAGE ──────────────────────────────────────────────────────────
function initConversationPage() {
  const canvas = document.getElementById('conv-avatar');
  initAvatar(canvas, appState.avatarDataUrl);

  // Restore chat history
  if (appState.chatMessages.length === 0) {
    addWelcomeMessage();
  } else {
    renderAllMessages();
  }
}

function addWelcomeMessage() {
  const welcome = {
    role: 'assistant',
    content: `నమస్కారం! నేను ప్రియ. 😊 \n\nI am Priya, your English learning friend! నేను మీకు ఇంగ్లీష్ నేర్పిస్తాను.\n\nLet's start! మీరు సిద్ధంగా ఉన్నారా? (Are you ready?) 🌟`,
    ts: Date.now()
  };
  appState.chatMessages.push(welcome);
  renderMessage(welcome);
}

function renderAllMessages() {
  const container = document.getElementById('chat-messages');
  container.innerHTML = '';
  appState.chatMessages.forEach(renderMessage);
}

function renderMessage(msg) {
  const container = document.getElementById('chat-messages');
  const div = document.createElement('div');
  div.className = `bubble bubble-${msg.role === 'assistant' ? 'ai' : 'user'}`;

  // Parse bridge mode format
  const text = msg.content || '';
  const englishMatch = text.match(/English:\s*(.+?)(?:\n|$)/i);
  const teluguMatch = text.match(/తెలుగు:\s*(.+?)(?:\||\n|$)/);

  if (englishMatch && teluguMatch && msg.role === 'assistant') {
    div.innerHTML = `<span>${escHtml(teluguMatch[1].trim())}</span><span class="bubble-telugu">${escHtml(englishMatch[1].trim())}</span>`;
  } else {
    div.textContent = text;
  }

  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function showTypingIndicator() {
  const container = document.getElementById('chat-messages');
  const el = document.createElement('div');
  el.className = 'typing-indicator';
  el.id = 'typing-indicator';
  el.innerHTML = `<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>`;
  container.appendChild(el);
  container.scrollTop = container.scrollHeight;
}

function hideTypingIndicator() {
  document.getElementById('typing-indicator')?.remove();
}

window.sendMessage = async function() {
  const input = document.getElementById('chat-input');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';

  const userMsg = { role: 'user', content: text, ts: Date.now() };
  appState.chatMessages.push(userMsg);
  renderMessage(userMsg);
  showTypingIndicator();

  // Award XP
  appState.progress = addXP(appState.progress, 'conversation_turn');

  try {
    const apiMessages = appState.chatMessages.slice(-10).map(m => ({ role: m.role, content: m.content }));
    let fullResponse = '';

    hideTypingIndicator();
    const aiBubble = document.createElement('div');
    aiBubble.className = 'bubble bubble-ai';
    document.getElementById('chat-messages').appendChild(aiBubble);

    for await (const chunk of streamChat(apiMessages, appState.chatMode, appState.chatTopic)) {
      fullResponse += chunk;
      aiBubble.textContent = fullResponse;
      document.getElementById('chat-messages').scrollTop = document.getElementById('chat-messages').scrollHeight;
    }

    // Re-render with proper formatting
    aiBubble.remove();
    const aiMsg = { role: 'assistant', content: fullResponse, ts: Date.now() };
    appState.chatMessages.push(aiMsg);
    renderMessage(aiMsg);

    // Speak the English part
    const englishMatch = fullResponse.match(/English:\s*(.+?)(?:\n|$)/i);
    const textToSpeak = englishMatch ? englishMatch[1] : fullResponse;
    speak(textToSpeak, () => {
      setEmotion('happy');
      const interval = simulateSpeechAmplitude(
        amp => setAmplitude(amp),
        () => setAmplitude(0)
      );
    });

    // Save
    await saveConversation(appState.chatMessages);
    appState.progress.totalConversations = (appState.progress.totalConversations || 0) + 1;
    const { newBadges, updatedBadges } = checkNewBadges(appState.progress);
    appState.progress.badges = updatedBadges;
    await saveProgress(appState.progress);
    newBadges.forEach(b => b && showBadgeToast(b));
    updateHeaderStats();

    // ── Win 1: Grammar correction (async, non-blocking) ──────────────────────
    // Only check English sentences of 4+ words, don't check Telugu-heavy input
    const isEnglishEnough = (text.match(/[a-zA-Z]+/g) || []).length >= 4;
    if (isEnglishEnough) {
      correctGrammar(text).then(result => {
        if (result && result.has_error) {
          showGrammarFeedback(result);
        }
      }).catch(() => {}); // silent fail — grammar check is best-effort
    }

  } catch (err) {
    hideTypingIndicator();
    showToast('⚠️', `Error: ${err.message}. Check your API key.`, 'error');
  }
};

// ── Grammar feedback bubble ───────────────────────────────────────────────────
function showGrammarFeedback(result) {
  const container = document.getElementById('chat-messages');
  if (!container) return;

  const div = document.createElement('div');
  div.style.cssText = `
    align-self: center;
    background: rgba(255,159,67,0.08);
    border: 1px solid rgba(255,159,67,0.3);
    border-radius: 12px;
    padding: 10px 14px;
    margin: 0 16px;
    font-size: 0.82rem;
    animation: bubbleIn 0.25s ease;
    max-width: 90%;
  `;
  div.innerHTML = `
    <div style="color:var(--accent-saffron);font-weight:700;margin-bottom:4px;">✏️ Grammar Tip</div>
    <div style="margin-bottom:4px;">
      <span style="color:var(--text-muted);">Try: </span>
      <span style="font-weight:600;color:var(--text-primary);">${escHtml(result.corrected)}</span>
    </div>
    <div class="telugu" style="font-size:0.8rem;color:var(--text-telugu);">${escHtml(result.telugu_explanation || '')}</div>
  `;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;

  // Auto-remove after 12 seconds
  setTimeout(() => div.remove(), 12000);
}

window.setMode = function(mode) {
  appState.chatMode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });
};

window.setTopic = function(topic) {
  appState.chatTopic = topic;
};

// Voice recording for chat
let mediaStream = null;
window.toggleRecording = async function() {
  if (appState.isRecording) {
    appState.isRecording = false;
    document.getElementById('mic-btn').classList.remove('recording');
    document.getElementById('recording-status').classList.add('hidden');

    const blob = await stopRecording();
    if (blob) {
      document.getElementById('chat-input').value = '🔄 Transcribing...';
      try {
        const text = await transcribeAudio(blob);
        document.getElementById('chat-input').value = text;
        if (text.trim()) sendMessage();
      } catch {
        document.getElementById('chat-input').value = '';
        showToast('⚠️', 'Could not transcribe. Please type instead.', 'error');
      }
    }
  } else {
    try {
      await startRecording();
      appState.isRecording = true;
      document.getElementById('mic-btn').classList.add('recording');
      document.getElementById('recording-status').classList.remove('hidden');
    } catch {
      showToast('🎤', 'Microphone permission denied. Please allow mic access.', 'error');
    }
  }
};

window.toggleHelpTelugu = async function() {
  const lastAiMsg = [...appState.chatMessages].reverse().find(m => m.role === 'assistant');
  if (!lastAiMsg) return;
  const status = document.getElementById('translate-status');
  status.textContent = 'అనువాదం చేస్తున్నారు... (Translating...)';
  status.classList.remove('hidden');
  try {
    const englishPart = lastAiMsg.content.match(/English:\s*(.+?)(?:\n|$)/i)?.[1] || lastAiMsg.content;
    const translated = await explainInTelugu(englishPart);
    status.textContent = translated;
    setTimeout(() => status.classList.add('hidden'), 8000);
  } catch {
    status.classList.add('hidden');
  }
};

// ─── LESSONS PAGE ──────────────────────────────────────────────────────────────
const LESSON_TRACKS = [
  { id: 'greetings', icon: '👋', title: 'Greetings & Introductions', telugu: 'శుభాకాంక్షలు', xp: 50 },
  { id: 'office_basics', icon: '💼', title: 'Office Basics', telugu: 'కార్యాలయం', xp: 50 },
  { id: 'phone_english', icon: '📞', title: 'Phone English', telugu: 'ఫోన్ ఇంగ్లీష్', xp: 60 },
  { id: 'job_interview', icon: '🤝', title: 'Job Interview', telugu: 'ఉద్యోగ ఇంటర్వ్యూ', xp: 70 },
  { id: 'email_writing', icon: '📧', title: 'Email Writing', telugu: 'ఇమెయిల్ రాయడం', xp: 70 },
  { id: 'asking_help', icon: '🙋', title: 'Asking for Help', telugu: 'సహాయం అడగడం', xp: 50 },
  { id: 'daily_life', icon: '🏠', title: 'Daily Life English', telugu: 'రోజువారీ జీవితం', xp: 50 },
  { id: 'numbers_money', icon: '💰', title: 'Numbers & Money', telugu: 'సంఖ్యలు & డబ్బు', xp: 60 },
];

function initLessonsPage() {
  const list = document.getElementById('lessons-list');
  list.innerHTML = '';
  const completed = appState.progress?.lessonsCompleted || [];

  LESSON_TRACKS.forEach(lesson => {
    const done = completed.includes(lesson.id);
    const card = document.createElement('div');
    card.className = 'lesson-card';
    card.innerHTML = `
      <div class="lesson-icon">${lesson.icon}</div>
      <div class="lesson-info">
        <div class="lesson-title">${lesson.title}</div>
        <div class="lesson-telugu telugu">${lesson.telugu}</div>
        <div class="lesson-meta">+${lesson.xp} XP${done ? ' · Completed' : ''}</div>
      </div>
      <div>${done ? '<span class="lesson-done">✅</span>' : '<span style="color:var(--text-muted)">→</span>'}</div>
    `;
    card.onclick = () => openLesson(lesson);
    list.appendChild(card);
  });
}

window.closeLessonPanel = function() {
  document.getElementById('lesson-panel').classList.add('hidden');
  document.getElementById('lessons-list').style.display = '';
};

async function openLesson(lesson) {
  document.getElementById('lessons-list').style.display = 'none';
  const panel = document.getElementById('lesson-panel');
  const card = document.getElementById('lesson-content-card');
  panel.classList.remove('hidden');

  card.innerHTML = `<div style="text-align:center;padding:20px;"><div style="font-size:2rem;animation:typingDot 1s infinite;">${lesson.icon}</div><div class="text-sm text-muted mt-8">Loading lesson from AI...</div><div class="telugu-sm">పాఠం లోడ్ అవుతోంది...</div></div>`;

  try {
    const content = await getLessonContent(lesson.title, 'beginner');
    if (!content) throw new Error('Empty response from AI');

    const vocabHTML = (content.vocabulary || []).map(v => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);">
        <div>
          <div style="font-weight:700;">${escHtml(v.word)}</div>
          <div class="text-sm" style="color:var(--text-secondary);font-style:italic;">${escHtml(v.example || '')}</div>
        </div>
        <div style="text-align:right;">
          <div class="telugu" style="font-size:0.9rem;">${escHtml(v.telugu)}</div>
          <button onclick="speak('${escAttr(v.word + '. ' + (v.example || ''))}')" style="background:none;border:none;cursor:pointer;font-size:1rem;margin-top:4px;">🔊</button>
        </div>
      </div>
    `).join('');

    card.innerHTML = `
      <div style="margin-bottom:16px;">
        <div style="font-size:0.75rem;color:var(--accent-violet);font-weight:700;text-transform:uppercase;letter-spacing:1px;">Lesson</div>
        <div style="font-size:1.3rem;font-weight:800;margin-top:4px;">${escHtml(content.title || lesson.title)}</div>
        <div class="telugu" style="font-size:1rem;color:var(--text-telugu);">${escHtml(content.telugu_title || lesson.telugu)}</div>
      </div>

      <div style="margin-bottom:20px;">
        <div style="font-weight:700;margin-bottom:8px;font-size:0.9rem;text-transform:uppercase;letter-spacing:0.5px;color:var(--text-muted);">Vocabulary</div>
        ${vocabHTML}
      </div>

      <div style="background:rgba(108,99,255,0.1);border:1px solid var(--border-strong);border-radius:var(--radius-md);padding:14px;margin-bottom:16px;">
        <div style="font-size:0.75rem;font-weight:700;color:var(--accent-violet);margin-bottom:6px;">⭐ KEY PHRASE</div>
        <div style="font-size:1.1rem;font-weight:700;">${escHtml(content.key_phrase || '')}</div>
        <div class="telugu" style="margin-top:4px;font-size:0.9rem;">${escHtml(content.telugu_key_phrase || '')}</div>
        <button onclick="speak('${escAttr(content.key_phrase || '')}')" class="btn btn-ghost" style="margin-top:10px;padding:8px 16px;font-size:0.85rem;">🔊 Hear it</button>
      </div>

      <div style="background:rgba(255,159,67,0.08);border:1px solid rgba(255,159,67,0.2);border-radius:var(--radius-md);padding:14px;margin-bottom:20px;">
        <div style="font-size:0.75rem;font-weight:700;color:var(--accent-saffron);margin-bottom:6px;">💬 PRACTICE</div>
        <div style="font-weight:600;">${escHtml(content.practice_prompt || '')}</div>
        <div class="telugu" style="margin-top:4px;font-size:0.9rem;color:var(--text-telugu);">${escHtml(content.telugu_prompt || '')}</div>
        <button onclick="practiceInChat('${escAttr(content.practice_prompt || '')}')" class="btn btn-saffron" style="margin-top:10px;padding:8px 16px;font-size:0.85rem;width:100%;">Practice with Priya 💬</button>
      </div>

      <button onclick="completeLesson('${lesson.id}', ${lesson.xp})" class="btn btn-primary btn-full">
        ✅ Mark Complete (+${lesson.xp} XP)
      </button>
    `;
  } catch (err) {
    console.error('Lesson load error:', err);
    card.innerHTML = `
      <div style="text-align:center;padding:20px;">
        <div style="font-size:2rem;margin-bottom:12px;">⚠️</div>
        <div style="color:var(--accent-rose);font-weight:700;margin-bottom:8px;">Could not load lesson</div>
        <div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:16px;">${escHtml(err.message)}</div>
        <div class="telugu-sm" style="margin-bottom:16px;">మీ Groq API కీ సరిగ్గా ఉందో చూసుకోండి</div>
        <button onclick="openLesson(window._lastLesson)" class="btn btn-primary" style="margin-bottom:8px;width:100%;">🔄 Try Again</button>
        <button onclick="closeLessonPanel()" class="btn btn-ghost" style="width:100%;">← Back</button>
      </div>`;
  }
  window._lastLesson = lesson;
}

window.practiceInChat = function(prompt) {
  navigateTo('conversation');
  setTimeout(() => {
    document.getElementById('chat-input').value = prompt;
    sendMessage();
  }, 300);
};

window.completeLesson = async function(lessonId, xp) {
  if (!appState.progress.lessonsCompleted.includes(lessonId)) {
    appState.progress.lessonsCompleted.push(lessonId);
    appState.progress = addXP(appState.progress, 'lesson_complete');
    await saveProgress(appState.progress);
    showToast('🎓', `Lesson complete! +${xp} XP earned`, 'success');
    updateHeaderStats();
  }
  closeLessonPanel();
  initLessonsPage();
};

// ─── PRONUNCIATION PAGE ────────────────────────────────────────────────────────
const PRON_PHRASES = [
  { english: 'Hello, nice to meet you!', telugu: 'హలో, కలిసినందుకు సంతోషం!', hint: 'HEL-lo, nice to MEET you' },
  { english: 'Thank you very much.', telugu: 'చాలా ధన్యవాదాలు.', hint: 'THANK you VE-ry much' },
  { english: 'Could you please repeat that?', telugu: 'దయచేసి మళ్ళీ చెప్పగలరా?', hint: 'could you PLEASE re-PEAT that' },
  { english: 'I will send you the report.', telugu: 'నేను మీకు నివేదిక పంపుతాను.', hint: 'I will SEND you the re-PORT' },
  { english: 'The meeting starts at ten o\'clock.', telugu: 'సమావేశం పది గంటలకు ప్రారంభమవుతుంది.', hint: 'the MEET-ing starts at TEN o\'clock' },
  { english: 'I understand the problem.', telugu: 'నాకు సమస్య అర్థమైంది.', hint: 'I un-der-STAND the PROB-lem' },
  { english: 'When is the deadline?', telugu: 'గడువు ఎప్పుడు?', hint: 'when is the DEAD-line' },
  { english: 'I am ready to start working.', telugu: 'నేను పని ప్రారంభించడానికి సిద్ధంగా ఉన్నాను.', hint: 'I am REA-dy to start WORK-ing' },
];

const PRON_DRILLS = [
  { label: '"th" sound', telugu: '"th" శబ్దం', words: ['the', 'this', 'think', 'three', 'thank'] },
  { label: '"v" vs "w"', telugu: '"v" మరియు "w"', words: ['very', 'work', 'village', 'water', 'voice'] },
  { label: 'Long vowels', telugu: 'పొడవైన అచ్చులు', words: ['seat', 'sheet', 'heat', 'meet', 'feet'] },
  { label: 'Short vowels', telugu: 'పొట్టి అచ్చులు', words: ['sit', 'ship', 'hit', 'bit', 'fit'] },
];

function initPronunciationPage() {
  appState.pronPhrases = [...PRON_PHRASES].sort(() => Math.random() - 0.5);
  appState.pronIndex = 0;
  renderPronPhrase();
  renderPronDrills();
}

function renderPronPhrase() {
  const phrase = appState.pronPhrases[appState.pronIndex % appState.pronPhrases.length];
  document.getElementById('pron-target-english').textContent = phrase.english;
  document.getElementById('pron-target-hint').textContent = `Hint: ${phrase.hint}`;
  document.getElementById('pron-target-telugu').textContent = phrase.telugu;
  document.getElementById('pron-feedback').classList.add('hidden');
  document.getElementById('pron-status').textContent = 'Tap mic and say the phrase above';
}

window.playTargetPhrase = function() {
  const phrase = appState.pronPhrases[appState.pronIndex % appState.pronPhrases.length];
  speak(phrase.english);
};

window.nextPronPhrase = function() {
  appState.pronIndex++;
  renderPronPhrase();
};

window.tryPronAgain = function() {
  document.getElementById('pron-feedback').classList.add('hidden');
  document.getElementById('pron-status').textContent = 'Tap mic and say the phrase above';
};

window.togglePronRecording = async function() {
  if (appState.isPronRecording) {
    appState.isPronRecording = false;
    document.getElementById('pron-mic-btn').classList.remove('recording');
    document.getElementById('pron-status').textContent = '⏳ Analyzing pronunciation...';

    const blob = await stopRecording();
    if (blob) {
      try {
        const spokenText = await transcribeAudio(blob);
        const target = appState.pronPhrases[appState.pronIndex % appState.pronPhrases.length];
        const feedback = await getPronunciationFeedback(spokenText, target.english);
        renderPronFeedback(feedback, spokenText);

        if (feedback.score >= 70) {
          appState.progress = addXP(appState.progress, feedback.score >= 90 ? 'pronunciation_perfect' : 'pronunciation_good');
          appState.progress.goodPronunciations = (appState.progress.goodPronunciations || 0) + 1;
          await saveProgress(appState.progress);
          updateHeaderStats();
        }
      } catch {
        document.getElementById('pron-status').textContent = 'Could not analyze. Try again.';
      }
    }
  } else {
    try {
      await startRecording();
      appState.isPronRecording = true;
      document.getElementById('pron-mic-btn').classList.add('recording');
      document.getElementById('pron-status').textContent = '🔴 Listening... tap to stop';
      document.getElementById('pron-status').style.color = 'var(--accent-rose)';
    } catch {
      showToast('🎤', 'Microphone access denied.', 'error');
    }
  }
};

function renderPronFeedback(feedback, spokenText) {
  const el = document.getElementById('pron-feedback');
  const score = feedback.score || 70;
  const scoreEl = document.getElementById('pron-score');
  scoreEl.textContent = `${score}/100`;
  scoreEl.className = 'score-pill ' + (score >= 80 ? 'score-great' : score >= 60 ? 'score-ok' : 'score-tryagain');

  document.getElementById('pron-what-good').innerHTML = `✅ ${escHtml(feedback.correct || 'Good attempt!')}`;
  document.getElementById('pron-issues').textContent = (feedback.issues || []).map(i => `⚠️ ${i}`).join('\n');
  document.getElementById('pron-tip').textContent = feedback.tip || '';
  document.getElementById('pron-encourage').textContent = feedback.telugu_encouragement || 'చాలా బాగుంది!';
  document.getElementById('pron-status').textContent = `You said: "${spokenText}"`;
  document.getElementById('pron-status').style.color = '';
  el.classList.remove('hidden');
}

function renderPronDrills() {
  const container = document.getElementById('pron-drills');
  container.innerHTML = '';
  PRON_DRILLS.forEach(drill => {
    const div = document.createElement('div');
    div.className = 'card';
    div.style.padding = '14px 16px';
    div.innerHTML = `
      <div class="flex justify-between items-center" style="margin-bottom:10px;">
        <div>
          <div style="font-weight:700;">${escHtml(drill.label)}</div>
          <div class="telugu-sm">${escHtml(drill.telugu)}</div>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        ${drill.words.map(w => `
          <button onclick="speak('${escAttr(w)}')" style="padding:8px 14px;background:var(--bg-elevated);border:1px solid var(--border);border-radius:var(--radius-md);color:var(--text-primary);font-size:0.95rem;font-weight:600;cursor:pointer;">
            ${escHtml(w)} 🔊
          </button>
        `).join('')}
      </div>
    `;
    container.appendChild(div);
  });
}

// ─── PHRASEBOOK PAGE ───────────────────────────────────────────────────────────
function initPhrasebookPage() {
  if (!appState.phrasesData) return;
  renderPhraseTabs();
  renderPhrases(appState.currentPhraseCat);
}

function renderPhraseTabs() {
  const container = document.getElementById('phrase-tabs');
  container.innerHTML = '';
  appState.phrasesData.categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = `mode-btn ${cat.id === appState.currentPhraseCat ? 'active' : ''}`;
    btn.style.cssText = 'flex-shrink:0;padding:8px 14px;border-radius:20px;white-space:nowrap;font-size:0.8rem;';
    btn.textContent = `${cat.icon} ${cat.label}`;
    btn.onclick = () => {
      appState.currentPhraseCat = cat.id;
      document.querySelectorAll('#phrase-tabs .mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderPhrases(cat.id);
    };
    container.appendChild(btn);
  });
}

function renderPhrases(catId, filter = '') {
  const container = document.getElementById('phrases-list');
  container.innerHTML = '';
  const cat = appState.phrasesData.categories.find(c => c.id === catId);
  if (!cat) return;

  const phrases = filter
    ? cat.phrases.filter(p =>
        p.english.toLowerCase().includes(filter.toLowerCase()) ||
        p.telugu.includes(filter) ||
        p.transliteration.toLowerCase().includes(filter.toLowerCase()))
    : cat.phrases;

  phrases.forEach(phrase => {
    const div = document.createElement('div');
    div.className = 'phrase-card';
    div.innerHTML = `
      <div class="flex justify-between items-center">
        <div style="flex:1;">
          <div class="phrase-english">${escHtml(phrase.english)}</div>
          <div class="phrase-telugu telugu">${escHtml(phrase.telugu)}</div>
          <div class="phrase-hint">${escHtml(phrase.transliteration)} · ${escHtml(phrase.audio_hint)}</div>
        </div>
        <button onclick="event.stopPropagation();speakPhrase('${escAttr(phrase.english)}')" class="btn-icon" style="flex-shrink:0;margin-left:8px;">🔊</button>
      </div>
    `;
    div.onclick = () => practicePhrase(phrase);
    container.appendChild(div);
  });

  if (phrases.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:32px;">No phrases found.</div>`;
  }
}

window.filterPhrases = function(query) {
  if (!query) {
    renderPhrases(appState.currentPhraseCat);
    return;
  }
  const container = document.getElementById('phrases-list');
  container.innerHTML = '';
  appState.phrasesData.categories.forEach(cat => {
    const matches = cat.phrases.filter(p =>
      p.english.toLowerCase().includes(query.toLowerCase()) ||
      p.telugu.includes(query)
    );
    matches.forEach(phrase => {
      const div = document.createElement('div');
      div.className = 'phrase-card';
      div.innerHTML = `
        <div class="flex justify-between items-center">
          <div style="flex:1;">
            <div class="phrase-english">${escHtml(phrase.english)}</div>
            <div class="phrase-telugu telugu">${escHtml(phrase.telugu)}</div>
            <div class="phrase-hint">${escHtml(phrase.transliteration)}</div>
          </div>
          <button onclick="event.stopPropagation();speakPhrase('${escAttr(phrase.english)}')" class="btn-icon" style="flex-shrink:0;margin-left:8px;">🔊</button>
        </div>
      `;
      div.onclick = () => practicePhrase(phrase);
      container.appendChild(div);
    });
  });
};

window.speakPhrase = function(text) { speak(text); };

async function practicePhrase(phrase) {
  speak(phrase.english);
  if (!appState.progress.phrasesLearned.includes(phrase.id)) {
    appState.progress.phrasesLearned.push(phrase.id);
    appState.progress = addXP(appState.progress, 'phrase_practiced');
    await saveProgress(appState.progress);
    updateHeaderStats();
  }
}

// ─── PROGRESS PAGE ─────────────────────────────────────────────────────────────
function initProgressPage() {
  const p = appState.progress;
  if (!p) return;

  document.getElementById('stat-streak').textContent = p.streak || 0;
  document.getElementById('stat-xp').textContent = p.xp || 0;
  document.getElementById('stat-convos').textContent = p.totalConversations || 0;

  const level = getLevel(p.xp || 0);
  const prog = getLevelProgress(p.xp || 0);
  const levelIcons = ['🌱', '📗', '📘', '💜', '💼', '🌟'];
  document.getElementById('progress-level-name').textContent = level.name;
  document.getElementById('progress-level-telugu').textContent = level.telugu;
  document.getElementById('progress-level-icon').textContent = levelIcons[level.index] || '🌟';
  document.getElementById('progress-level-bar').style.width = `${prog}%`;
  document.getElementById('progress-xp-now').textContent = `${p.xp || 0} XP`;
  document.getElementById('progress-xp-next').textContent = `${level.maxXP - (p.xp || 0)} XP to next level`;

  renderBadges(p.badges || []);
}

function renderBadges(earnedIds) {
  const grid = document.getElementById('badges-grid');
  grid.innerHTML = '';
  BADGES.forEach(badge => {
    const earned = earnedIds.includes(badge.id);
    const div = document.createElement('div');
    div.className = `badge-item ${earned ? 'earned' : 'locked'}`;
    div.title = badge.desc;
    div.innerHTML = `
      <div class="badge-icon">${badge.icon}</div>
      <div class="badge-name">${badge.name}</div>
      <div class="telugu-sm">${badge.telugu}</div>
    `;
    grid.appendChild(div);
  });
}

window.changeAvatar = function() {
  document.getElementById('change-avatar-input').click();
};

window.handleAvatarChange = async function(event) {
  const file = event.target.files[0];
  if (!file) return;
  appState.avatarDataUrl = await saveAvatar(file);
  const homeCanvas = document.getElementById('home-avatar');
  const convCanvas = document.getElementById('conv-avatar');
  if (homeCanvas) initAvatar(homeCanvas, appState.avatarDataUrl);
  if (convCanvas) initAvatar(convCanvas, appState.avatarDataUrl);
  showToast('📸', 'Avatar updated! Stored privately on your phone.', 'success');
};

window.changeApiKeys = function() {
  const newGroq = prompt('Enter new Groq API key:');
  if (!newGroq) return;
  const newGemini = prompt('Enter new Gemini API key (leave blank to keep current):');
  saveApiKeys(newGroq, newGemini || appState.apiKeys?.gemini || '').then(() => {
    setGroqKey(newGroq);
    if (newGemini) setGeminiKey(newGemini);
    showToast('🔑', 'API keys updated and encrypted!', 'success');
  });
};

window.exportBackupData = async function() {
  try {
    await exportBackup();
    showToast('💾', 'Encrypted backup downloaded! Keep it safe.', 'success');
  } catch { showToast('❌', 'Backup failed.', 'error'); }
};

// ─── Header Stats ──────────────────────────────────────────────────────────────
function updateHeaderStats() {
  const p = appState.progress;
  if (!p) return;
  document.getElementById('header-streak').textContent = `🔥 ${p.streak || 0}`;
  document.getElementById('header-xp').textContent = `⚡ ${p.xp || 0} XP`;
}

// ─── Toast Notifications ───────────────────────────────────────────────────────
function showToast(icon, text, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast';
  const colors = { success: 'var(--accent-green)', error: 'var(--accent-rose)', info: 'var(--accent-violet)' };
  toast.style.borderColor = colors[type] || colors.info;
  toast.innerHTML = `<span class="toast-icon">${icon}</span><span class="toast-text">${escHtml(text)}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

function showBadgeToast(badge) {
  showToast(badge.icon, `New badge: ${badge.name}! ${badge.telugu} (+${badge.xp} XP)`, 'success');
}

// ─── Utilities ─────────────────────────────────────────────────────────────────
function showError(id, msg) {
  const el = document.getElementById(id);
  if (el) { el.textContent = msg; el.classList.remove('hidden'); }
}

function hideError(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

function escHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escAttr(str) {
  return String(str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

// Expose speak globally for inline handlers
window.speak = speak;

// Init pronunciation page when navigating to it
const origNavigateTo = window.navigateTo;
window.navigateTo = function(nav) {
  origNavigateTo(nav);
  if (nav === 'pronunciation') initPronunciationPage();
};
