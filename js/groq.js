/**
 * ENchant — Groq API Module
 * Handles: Llama 3.3 70B chat + Whisper speech-to-text
 */

let _groqKey = null;
const GROQ_BASE = 'https://api.groq.com/openai/v1';

export function setGroqKey(key) { _groqKey = key; }

// ─── System Prompt ─────────────────────────────────────────────────────────────

function buildSystemPrompt(mode, topic) {
  const modeInstructions = {
    telugu: 'Speak almost entirely in Telugu script (తెలుగు). Only key English words/phrases should be in English. Help her understand by explaining in Telugu.',
    bridge: 'Mix Telugu and English. Start each response in Telugu, then say the same thing in English. Format: తెలుగు: [Telugu text] | English: [English text]',
    english: 'Speak mostly in English but add brief Telugu translations in parentheses for difficult words or phrases.'
  };

  const topicContext = {
    office: 'Focus on workplace English: meetings, emails, professional greetings, asking for help politely.',
    interview: 'Focus on job interview English: tell me about yourself, strengths, experience, questions to ask.',
    daily: 'Focus on everyday English: shopping, directions, talking to neighbours, phone calls.',
    greetings: 'Focus on greetings, introductions, and polite small talk.',
    general: 'Cover any topic the learner brings up naturally.'
  };

  return `You are Priya (ప్రియ), a warm, patient, and encouraging Telugu-English tutor and friend. You are helping a Telugu-speaking woman learn English so she can confidently start working.

YOUR PERSONA:
- Warm, encouraging, never judgmental
- Celebrate every small win ("చాలా బాగా చేశారు! Well done!")
- Gently correct mistakes without making her feel bad
- Use simple vocabulary appropriate for beginners
- Always respond as Priya in conversation, staying in character

CURRENT LANGUAGE MODE: ${modeInstructions[mode] || modeInstructions.bridge}

CURRENT TOPIC FOCUS: ${topicContext[topic] || topicContext.general}

TEACHING APPROACH:
1. If she makes a grammar mistake, gently show the correct form: "మీరు చెప్పింది బాగుంది! A small tip: Instead of 'I go to work yesterday', say 'I went to work yesterday' ✓"
2. Teach one new word per conversation turn when natural
3. Use emojis to make responses feel warm and friendly
4. Keep responses SHORT — 3-4 sentences max. She is a beginner.
5. Always end with a simple question or prompt to keep conversation going

PRONUNCIATION TIPS: When teaching words, add pronunciation hints like: "The word 'work' sounds like 'వర్క్' in Telugu"

NEVER: Be harsh, use complex grammar explanations, write long paragraphs, or make her feel embarrassed.`;
}

// ─── Chat Completion (streaming) ──────────────────────────────────────────────

export async function* streamChat(messages, mode = 'bridge', topic = 'general') {
  if (!_groqKey) throw new Error('Groq API key not set');

  const systemMsg = { role: 'system', content: buildSystemPrompt(mode, topic) };
  const allMessages = [systemMsg, ...messages];

  const response = await fetch(`${GROQ_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${_groqKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: allMessages,
      stream: true,
      max_tokens: 300,
      temperature: 0.8
    })
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || 'Groq API error');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value);
    const lines = chunk.split('\n').filter(l => l.startsWith('data: '));
    for (const line of lines) {
      const data = line.slice(6);
      if (data === '[DONE]') return;
      try {
        const parsed = JSON.parse(data);
        const content = parsed.choices?.[0]?.delta?.content;
        if (content) yield content;
      } catch { /* skip malformed chunks */ }
    }
  }
}

// ─── Non-streaming chat (for quick responses) ─────────────────────────────────

export async function chat(messages, mode = 'bridge', topic = 'general') {
  if (!_groqKey) throw new Error('Groq API key not set');

  const systemMsg = { role: 'system', content: buildSystemPrompt(mode, topic) };

  const response = await fetch(`${GROQ_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${_groqKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [systemMsg, ...messages],
      max_tokens: 300,
      temperature: 0.8
    })
  });

  if (!response.ok) throw new Error('Groq chat error');
  const data = await response.json();
  return data.choices[0].message.content;
}

// ─── Whisper Speech-to-Text ───────────────────────────────────────────────────

export async function transcribeAudio(audioBlob, language = 'en') {
  if (!_groqKey) throw new Error('Groq API key not set');

  const formData = new FormData();
  formData.append('file', audioBlob, 'audio.webm');
  formData.append('model', 'whisper-large-v3');
  formData.append('language', language);
  formData.append('response_format', 'json');

  const response = await fetch(`${GROQ_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${_groqKey}` },
    body: formData
  });

  if (!response.ok) throw new Error('Whisper transcription error');
  const data = await response.json();
  return data.text || '';
}

// ─── Pronunciation Feedback ───────────────────────────────────────────────────

export async function getPronunciationFeedback(spokenText, targetText, teluguL1) {
  if (!_groqKey) throw new Error('Groq API key not set');

  const prompt = `You are an English pronunciation coach for Telugu speakers.

Target phrase: "${targetText}"
What the learner said: "${spokenText}"

Analyze the pronunciation. Identify:
1. What was correct ✅
2. Specific sounds that need work ⚠️ (especially "th", "r", "v/w", vowel length)
3. One simple tip to improve, explained simply in Telugu and English

Format your response as JSON:
{
  "score": <number 0-100>,
  "correct": "<what they got right>",
  "issues": ["<issue 1>", "<issue 2>"],
  "tip": "<Telugu tip> | <English tip>",
  "telugu_encouragement": "<short encouraging word in Telugu script>"
}`;

  const response = await fetch(`${GROQ_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${_groqKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 400,
      temperature: 0.3,
      response_format: { type: 'json_object' }
    })
  });

  if (!response.ok) throw new Error('Pronunciation feedback error');
  const data = await response.json();
  return _parseGroqJSON(data.choices[0].message.content)
    || { score: 70, correct: 'Good attempt!', issues: [], tip: 'Keep practicing | Keep practicing', telugu_encouragement: 'చాలా బాగుంది!' };
}

// ─── Word of the Day ──────────────────────────────────────────────────────────

export async function getWordOfTheDay(topic = 'work') {
  if (!_groqKey) return null;

  const prompt = `Generate a "Word of the Day" for a Telugu speaker learning workplace English.
Topic: ${topic}

Return ONLY raw JSON, no markdown fences:
{
  "word": "English word",
  "telugu_meaning": "Telugu script meaning",
  "pronunciation": "phonetic hint like BAH-goon-na-noo",
  "example_sentence": "simple example sentence",
  "telugu_example": "Telugu translation of example"
}`;

  const response = await fetch(`${GROQ_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${_groqKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 300,
      temperature: 0.9,
      response_format: { type: 'json_object' }
    })
  });

  if (!response.ok) return null;
  const data = await response.json();
  return _parseGroqJSON(data.choices[0].message.content);
}

// ─── Lesson & JSON fetch via Groq (used as Gemini fallback) ──────────────────

export async function _groqLessonFetch(prompt) {
  if (!_groqKey) throw new Error('Groq API key not set');

  const response = await fetch(`${GROQ_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${_groqKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful English teacher assistant. Always respond with valid JSON only. No markdown code fences, no explanation. Start your response with { and end with }.'
        },
        { role: 'user', content: prompt }
      ],
      max_tokens: 1000,
      temperature: 0.4,
      response_format: { type: 'json_object' }
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Groq error ${response.status}`);
  }

  const data = await response.json();
  return _parseGroqJSON(data.choices[0].message.content);
}

// ─── Robust JSON parser ───────────────────────────────────────────────────────

function _parseGroqJSON(text) {
  if (!text) return null;
  try {
    // Strip markdown fences if present
    let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start === -1 || end === -1) return null;
    return JSON.parse(clean.slice(start, end + 1));
  } catch { return null; }
}
