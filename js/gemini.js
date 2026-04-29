/**
 * ENchant — Gemini API Module
 * Handles: Telugu↔English translation + Google Search grounding for real-world knowledge
 */

let _geminiKey = null;
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const MODEL = 'gemini-2.0-flash';

export function setGeminiKey(key) { _geminiKey = key; }

// ─── Core generation helper ───────────────────────────────────────────────────

async function generate(prompt, useSearch = false) {
  if (!_geminiKey) throw new Error('NO_GEMINI_KEY');

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 1200 }
  };

  if (useSearch) {
    body.tools = [{ google_search: {} }];
  }

  const response = await fetch(
    `${GEMINI_BASE}/models/${MODEL}:generateContent?key=${_geminiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }
  );

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || 'Gemini API error');
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

// ─── Telugu → English Translation ─────────────────────────────────────────────

export async function translateToEnglish(teluguText) {
  const prompt = `Translate this Telugu text to English. Give only the translation, nothing else.

Telugu: ${teluguText}
English:`;
  return generate(prompt);
}

// ─── English → Telugu Translation ─────────────────────────────────────────────

export async function translateToTelugu(englishText) {
  const prompt = `Translate this English text to Telugu script. Give only the Telugu translation.

English: ${englishText}
Telugu:`;
  return generate(prompt);
}

// ─── Explain a word/phrase in Telugu ─────────────────────────────────────────

export async function explainInTelugu(englishWordOrPhrase) {
  const prompt = `You are teaching a Telugu-speaking beginner what an English word or phrase means.

Explain "${englishWordOrPhrase}" in simple Telugu script (not transliteration).
Include:
1. Telugu meaning
2. When/how to use it at work
3. One simple example sentence

Keep it short — max 4 lines. Use Telugu script for explanations.`;
  return generate(prompt);
}

// ─── Real-world Knowledge (Gemini + Google Search) ────────────────────────────

export async function askWithWebSearch(question) {
  const prompt = `A Telugu woman is learning English to start working. She asked this question:

"${question}"

Answer in simple English first (2-3 sentences), then give a brief Telugu explanation.
If this is about workplace terms, current events, or practical knowledge, use accurate information.

Format:
English: [simple answer]
తెలుగు: [Telugu explanation]`;

  return generate(prompt, true); // useSearch = true
}

// ─── Get lesson content — Gemini preferred, Groq fallback ────────────────────

export async function getLessonContent(topic, level = 'beginner') {
  const prompt = `Create a short English lesson for a Telugu-speaking beginner learning for workplace use.

Topic: ${topic}
Level: ${level}

IMPORTANT: Return ONLY raw JSON. No markdown, no code fences, no explanation. Start with { and end with }.

{
  "title": "lesson title in English",
  "telugu_title": "lesson title in Telugu script",
  "vocabulary": [
    {"word": "English word", "telugu": "Telugu script meaning", "example": "simple example sentence"},
    {"word": "English word", "telugu": "Telugu script meaning", "example": "simple example sentence"},
    {"word": "English word", "telugu": "Telugu script meaning", "example": "simple example sentence"},
    {"word": "English word", "telugu": "Telugu script meaning", "example": "simple example sentence"}
  ],
  "key_phrase": "most important phrase to remember",
  "telugu_key_phrase": "Telugu translation of key phrase",
  "practice_prompt": "simple question to practice speaking in English",
  "telugu_prompt": "same question in Telugu script"
}`;

  return _fetchLessonJSON(prompt);
}

// ─── Internal: try Gemini first, fall back to Groq ────────────────────────────

async function _fetchLessonJSON(prompt) {
  // Try Gemini if key available
  if (_geminiKey) {
    try {
      const text = await generate(prompt);
      const parsed = _parseJSON(text);
      if (parsed) return parsed;
    } catch (e) {
      if (e.message !== 'NO_GEMINI_KEY') console.warn('Gemini failed, trying Groq:', e.message);
    }
  }

  // Fallback: Groq (always available)
  return _fetchLessonFromGroq(prompt);
}

async function _fetchLessonFromGroq(prompt) {
  // Dynamically import groq to avoid circular dep issues
  const { _groqLessonFetch } = await import('./groq.js');
  return _groqLessonFetch(prompt);
}

// ─── JSON parsing helper — strips markdown fences robustly ───────────────────

function _parseJSON(text) {
  if (!text) return null;
  try {
    // Strip ```json ... ``` or ``` ... ``` fences
    let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    // Extract first { ... } block
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start === -1 || end === -1) return null;
    clean = clean.slice(start, end + 1);
    return JSON.parse(clean);
  } catch {
    return null;
  }
}

// ─── Grammar correction with Telugu explanation ───────────────────────────────

export async function correctGrammar(sentence) {
  const prompt = `A Telugu speaker learning English wrote this sentence: "${sentence}"

If it has grammar errors:
1. Show the corrected version
2. Explain the error simply in Telugu script (1-2 lines max)
3. Give a tip in both Telugu and English

If it's correct, praise them in Telugu!

Return JSON:
{
  "has_error": true/false,
  "corrected": "<corrected sentence or original if correct>",
  "telugu_explanation": "<Telugu script explanation>",
  "tip": "<English tip>",
  "praise": "<Telugu encouragement>"
}`;

  const text = await generate(prompt);
  return _parseJSON(text);
}

// ─── Daily Tip ────────────────────────────────────────────────────────────────

export async function getDailyTip() {
  const tips = [
    'workplace communication', 'polite phrases', 'email writing',
    'phone calls', 'meeting vocabulary', 'asking for help',
    'giving feedback', 'time expressions'
  ];
  const topic = tips[Math.floor(Math.random() * tips.length)];

  const prompt = `Give ONE practical English tip for Telugu speakers learning workplace English.
Topic: ${topic}

Return JSON:
{
  "tip_english": "<practical tip in English, 1 sentence>",
  "tip_telugu": "<same tip in Telugu script>",
  "example": "<one example sentence>",
  "common_mistake": "<common mistake Telugu speakers make in this area>"
}`;

  if (_geminiKey) {
    try {
      const text = await generate(prompt);
      const parsed = _parseJSON(text);
      if (parsed) return parsed;
    } catch {}
  }
  // Groq fallback for tip
  try {
    const { _groqLessonFetch } = await import('./groq.js');
    return _groqLessonFetch(prompt);
  } catch { return null; }
}
