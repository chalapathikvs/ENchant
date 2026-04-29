# ✨ ENchant — English Learning App for Telugu Speakers

> **మీ ఇంగ్లీష్ నేర్చుకోవడం ప్రారంభించండి** — Start your English journey today

An AI-powered Progressive Web App (PWA) that helps Telugu speakers learn English for work. Features a personal AI companion named **Priya (ప్రియ)** who speaks both Telugu and English, animated avatar support, encrypted local storage, and gamified learning paths.

---

## 🌟 Features

| Feature | Description |
|---|---|
| 🤖 **AI Companion "Priya"** | Powered by Groq Llama 3.3 70B — real-time streaming conversation |
| 🎤 **Voice Input** | Groq Whisper speech-to-text for hands-free practice |
| 🗣️ **Text-to-Speech** | Browser TTS reads all English responses aloud |
| 🖼️ **Custom Avatar** | Upload your own photo — animated with mouth sync, blink, bob |
| 🔐 **Encrypted Storage** | AES-256-GCM via Web Crypto API — data never leaves your device |
| 🌐 **Telugu↔English** | Gemini API with Google Search grounding for real-world knowledge |
| 📚 **8 Lesson Tracks** | AI-generated lessons tailored for workplace English |
| 🗣️ **Pronunciation Coach** | Record yourself, get scored, targeted drills for Telugu speakers |
| 📖 **Phrasebook** | 40+ offline phrases across 5 job-focused categories |
| 🎮 **Gamification** | XP, streaks, badges, level progression |
| 📱 **PWA** | Installable on Android, works offline, no app store needed |
| 💾 **Encrypted Backup** | Export/import your data as `.enchant` file |

---

## 🚀 Deployment (GitHub Pages)

### Step 1 — Create & configure your repo

```bash
# 1. Create a new repo on github.com named "enchant" (public, with README)

# 2. Clone it locally
git clone https://github.com/YOUR-USERNAME/enchant.git
cd enchant
```

### Step 2 — Add the files

Copy all project files into the `enchant/` folder you cloned, then:

```bash
git add .
git commit -m "🚀 Initial ENchant deployment"
git push origin main
```

### Step 3 — Enable GitHub Pages

1. Go to your repo on GitHub
2. Click **Settings** → **Pages** (left sidebar)
3. Source: **Deploy from a branch**
4. Branch: `main` | Folder: `/ (root)`
5. Click **Save**

Your app will be live at:
```
https://YOUR-USERNAME.github.io/enchant/
```
*(Takes ~60 seconds for first deploy)*

### Step 4 — Update the manifest scope

Edit `manifest.json` and update the URLs to match your GitHub Pages URL:
```json
"start_url": "/enchant/",
"scope": "/enchant/"
```

And in `sw.js`, update all `/enchant/` paths if you named your repo differently.

---

## 📱 Install on Android

1. Open Chrome on Android
2. Navigate to `https://YOUR-USERNAME.github.io/enchant/`
3. Tap the **⋮ menu** → **"Add to Home screen"**
4. Tap **Add**
5. ENchant icon appears on your home screen like a native app!

---

## 🔑 API Keys Required

### Groq API (Required — free tier available)
- Sign up at [console.groq.com](https://console.groq.com)
- Create an API key
- Free tier: generous limits for personal use
- Powers: **AI conversation (Llama 3.3)** + **Speech-to-text (Whisper)**

### Gemini API (Optional — free tier available)
- Get key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
- Free tier: 1500 requests/day
- Powers: **Telugu↔English translation** + **Web search grounding** + **Daily tips**

> ⚠️ **Security note:** For personal/family use, API keys stored in the encrypted IndexedDB are safe. If you share this app publicly, set up a proxy using [Cloudflare Workers](https://workers.cloudflare.com/) (free).

---

## 🔐 Security & Privacy

| Data | Storage | Encrypted |
|---|---|---|
| Avatar photo | IndexedDB (device only) | ✅ AES-256-GCM |
| API keys | IndexedDB (device only) | ✅ AES-256-GCM |
| Chat history | IndexedDB (device only) | ✅ AES-256-GCM |
| Progress/XP | IndexedDB (device only) | ✅ AES-256-GCM |
| Backup file | User downloads manually | ✅ Remains encrypted |

- **PIN-derived key**: Your 4-digit PIN → PBKDF2 (200,000 iterations) → AES-256-GCM key
- **Key never stored**: The crypto key exists only in memory while the app is open
- **No server**: Zero backend — your data never leaves your phone
- **Photo stays local**: Avatar is never sent to any API or server

---

## 🏗️ Project Structure

```
enchant/
├── index.html              ← Full PWA shell (all pages)
├── manifest.json           ← PWA install config
├── sw.js                   ← Service worker (offline cache)
├── css/
│   └── app.css             ← Full stylesheet (dark indigo + saffron theme)
├── js/
│   ├── app.js              ← Main router + all page logic
│   ├── storage.js          ← AES-256-GCM encrypted IndexedDB
│   ├── groq.js             ← Groq API (Llama chat + Whisper STT)
│   ├── gemini.js           ← Gemini API (translation + web search)
│   ├── speech.js           ← Web Speech API (mic + TTS)
│   ├── avatar.js           ← Canvas avatar animation
│   └── gamification.js     ← XP, streaks, badges, levels
├── data/
│   └── phrases_te_en.json  ← 40+ Telugu-English phrases (offline)
└── icons/
    ├── icon-192.png
    ├── icon-512.png
    └── apple-touch-icon.png
```

---

## 🧠 AI Architecture

```
User speaks (mic held)
        ↓
Web Speech API → text (instant, free)
   OR Groq Whisper → text (more accurate)
        ↓
Groq Llama 3.3 70B
  System prompt: Priya persona + Telugu mode + job topic
  Response streams in ~380ms
        ↓
If translation needed → Gemini Flash
If knowledge question → Gemini + Google Search grounding
        ↓
Browser TTS reads English aloud
Avatar mouth animates to audio amplitude
```

---

## 🎮 Gamification System

| Action | XP |
|---|---|
| Complete a lesson | +50 XP |
| Conversation turn | +5 XP |
| Good pronunciation (70+) | +20 XP |
| Perfect pronunciation (90+) | +40 XP |
| Practice a phrase | +10 XP |
| Daily streak bonus | +30 XP |

### Levels
| Level | XP Range |
|---|---|
| 🌱 Beginner | 0–200 |
| 📗 Learner | 200–500 |
| 📘 Speaker | 500–1000 |
| 💜 Confident | 1000–2000 |
| 💼 Office Ready | 2000–4000 |
| 🌟 Fluent | 4000+ |

---

## 🛠️ Local Development

```bash
# No build step needed! Pure HTML/CSS/JS ES modules

# Option 1: VS Code Live Server extension
# Right-click index.html → Open with Live Server

# Option 2: Python simple server
python3 -m http.server 8080
# Then open: http://localhost:8080

# Option 3: Node http-server
npx http-server -p 8080
```

> **Note:** The app uses ES modules (`type="module"`), so it needs to be served via HTTP, not opened as a `file://` URL.

---

## 🔧 Customization

### Change AI Persona Name
In `js/groq.js`, find the system prompt and change "Priya" to any name.

### Add More Phrases
Edit `data/phrases_te_en.json` — follow the existing structure to add new categories or phrases.

### Change App Colors
All colors are CSS variables in `css/app.css` under `:root {}`. Change `--accent-violet` and `--accent-saffron` to your preferred palette.

### Add More Lesson Topics
In `js/app.js`, find `LESSON_TRACKS` array and add new entries. Gemini will auto-generate the lesson content.

---

## 📋 Roadmap / Future Ideas

- [ ] Offline lesson content (pre-cache AI responses)
- [ ] Cloudflare Workers proxy for public deployment
- [ ] Multiple user profiles
- [ ] Spaced repetition for vocabulary review
- [ ] WhatsApp-style voice message practice
- [ ] Progress sharing (optional, opt-in)
- [ ] More Indian languages (Hindi, Tamil, Kannada)

---

## 🙏 Credits

Built with love for Telugu speakers starting their English journey.

- **AI**: [Groq](https://groq.com) (Llama 3.3 70B + Whisper) + [Google Gemini](https://gemini.google.com)
- **Storage**: Web Crypto API (AES-256-GCM)
- **Fonts**: Google Fonts (Baloo Tamma 2 + Noto Sans Telugu)
- **Icons**: Emoji + custom PIL-generated PWA icons

---

*చాలా బాగా చేయండి! (Do great!)* ✨
