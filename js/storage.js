/**
 * ENchant Encrypted Storage
 * AES-256-GCM encryption via Web Crypto API
 * Data stays 100% local in IndexedDB — never leaves device
 */

const DB_NAME = 'enchant_db';
const DB_VERSION = 1;
const STORE_NAME = 'encrypted_store';

let _db = null;
let _cryptoKey = null;

// ─── IndexedDB Setup ───────────────────────────────────────────────────────────

function openDB() {
  return new Promise((resolve, reject) => {
    if (_db) return resolve(_db);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = e => { _db = e.target.result; resolve(_db); };
    req.onerror = () => reject(req.error);
  });
}

// ─── Crypto Key Derivation ─────────────────────────────────────────────────────

async function deriveKey(pin) {
  const enc = new TextEncoder();
  // Use a fixed salt scoped to this app (non-secret, just for key stretching)
  const salt = enc.encode('ENchant_salt_v1_telugu_english');
  const keyMaterial = await crypto.subtle.importKey(
    'raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable
    ['encrypt', 'decrypt']
  );
}

// ─── Public API ────────────────────────────────────────────────────────────────

/**
 * Initialize storage with user PIN.
 * Call on every app start.
 */
export async function initStorage(pin) {
  _cryptoKey = await deriveKey(pin);
  await openDB();
}

/**
 * Check if storage has been set up (has a PIN hash stored)
 */
export async function isStorageSetup() {
  try {
    const db = await openDB();
    return new Promise(resolve => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get('_setup');
      req.onsuccess = () => resolve(!!req.result);
      req.onerror = () => resolve(false);
    });
  } catch { return false; }
}

/**
 * Mark storage as set up (store PIN verification token)
 */
export async function markStorageSetup(pin) {
  // Store encrypted sentinel so we can verify PIN later
  await setItem('_setup', { created: Date.now(), app: 'ENchant' });
}

/**
 * Verify PIN by attempting to decrypt the sentinel
 */
export async function verifyPin(pin) {
  try {
    const testKey = await deriveKey(pin);
    const savedKey = _cryptoKey;
    _cryptoKey = testKey;
    const result = await getItem('_setup');
    if (!result) { _cryptoKey = savedKey; return false; }
    return true;
  } catch {
    return false;
  }
}

/**
 * Encrypt and store a value
 */
export async function setItem(key, value) {
  if (!_cryptoKey) throw new Error('Storage not initialized');
  const db = await openDB();
  const enc = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    _cryptoKey,
    enc.encode(JSON.stringify(value))
  );
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put({
      id: key,
      iv: Array.from(iv),
      data: Array.from(new Uint8Array(encrypted)),
      ts: Date.now()
    });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Retrieve and decrypt a value
 */
export async function getItem(key) {
  if (!_cryptoKey) throw new Error('Storage not initialized');
  const db = await openDB();
  return new Promise(async (resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = async () => {
      if (!req.result) return resolve(null);
      try {
        const { iv, data } = req.result;
        const decrypted = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: new Uint8Array(iv) },
          _cryptoKey,
          new Uint8Array(data)
        );
        resolve(JSON.parse(new TextDecoder().decode(decrypted)));
      } catch { resolve(null); }
    };
    req.onerror = () => reject(req.error);
  });
}

/**
 * Delete a stored item
 */
export async function removeItem(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Export full encrypted backup as downloadable blob
 * User can save to SD card or anywhere they choose
 */
export async function exportBackup() {
  const db = await openDB();
  const allData = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  // Backup is raw encrypted blobs — cannot be read without PIN
  const backup = { app: 'ENchant', version: 1, ts: Date.now(), data: allData };
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `enchant_backup_${new Date().toISOString().split('T')[0]}.enchant`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Store avatar image as base64 in encrypted storage
 */
export async function saveAvatar(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async e => {
      await setItem('avatar_image', { dataUrl: e.target.result, name: file.name });
      resolve(e.target.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Get avatar image data URL
 */
export async function getAvatar() {
  const data = await getItem('avatar_image');
  return data ? data.dataUrl : null;
}

/**
 * Store API keys encrypted
 */
export async function saveApiKeys(groqKey, geminiKey) {
  await setItem('api_keys', { groq: groqKey, gemini: geminiKey, saved: Date.now() });
}

/**
 * Get API keys
 */
export async function getApiKeys() {
  return await getItem('api_keys');
}

/**
 * Save progress data
 */
export async function saveProgress(data) {
  await setItem('progress', data);
}

/**
 * Get progress data
 */
export async function getProgress() {
  const data = await getItem('progress');
  return data || {
    xp: 0,
    streak: 0,
    lastStudied: null,
    badges: [],
    lessonsCompleted: [],
    phrasesLearned: [],
    totalConversations: 0,
    pronunciationScore: 0
  };
}

/**
 * Save conversation history (last 50 messages)
 */
export async function saveConversation(messages) {
  const trimmed = messages.slice(-50);
  await setItem('conversation_history', trimmed);
}

export async function getConversation() {
  return await getItem('conversation_history') || [];
}

/**
 * Lock storage (clear key from memory)
 */
export function lockStorage() {
  _cryptoKey = null;
}
