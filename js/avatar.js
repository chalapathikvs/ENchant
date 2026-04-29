/**
 * ENchant — Avatar Module
 * Animates uploaded photo with:
 * - Mouth open/close synced to speech amplitude
 * - Gentle breathing/bob animation
 * - Blinking eyes
 * - Emotion overlays (happy, thinking, encouraging)
 */

let _canvas = null;
let _ctx = null;
let _img = null;
let _amplitude = 0;
let _blinkTimer = 0;
let _blinkState = 0; // 0=open, 1=closing, 2=closed, 3=opening
let _bobOffset = 0;
let _bobTime = 0;
let _animFrame = null;
let _emotion = 'neutral'; // neutral | happy | thinking | encouraging
let _emotionTimer = 0;
let _isLoaded = false;

export function initAvatar(canvasEl, imageUrl) {
  _canvas = canvasEl;
  _ctx = canvasEl.getContext('2d');

  if (!imageUrl) {
    drawPlaceholderAvatar();
    return;
  }

  _img = new Image();
  _img.onload = () => {
    _isLoaded = true;
    startAnimationLoop();
  };
  _img.onerror = () => {
    _isLoaded = false;
    drawPlaceholderAvatar();
  };
  _img.src = imageUrl;
}

export function setAmplitude(value) {
  _amplitude = value; // 0.0 - 1.0
}

export function setEmotion(emotion) {
  _emotion = emotion;
  _emotionTimer = 120; // show for 2 seconds at 60fps
}

export function destroyAvatar() {
  if (_animFrame) cancelAnimationFrame(_animFrame);
  _animFrame = null;
  _isLoaded = false;
}

// ─── Main Animation Loop ──────────────────────────────────────────────────────

function startAnimationLoop() {
  if (_animFrame) cancelAnimationFrame(_animFrame);

  const SIZE = _canvas.width;
  let frame = 0;

  const draw = () => {
    _animFrame = requestAnimationFrame(draw);
    frame++;

    // Bob animation (gentle up/down breathing)
    _bobTime += 0.02;
    _bobOffset = Math.sin(_bobTime) * 2;

    // Blink logic
    updateBlink(frame);

    _ctx.clearRect(0, 0, SIZE, SIZE);

    // Draw circular clipped photo
    drawAvatarPhoto(SIZE);

    // Draw mouth animation overlay
    if (_amplitude > 0.05) {
      drawMouthOverlay(SIZE);
    }

    // Draw blink overlay
    drawBlinkOverlay(SIZE);

    // Draw emotion overlay
    if (_emotionTimer > 0) {
      drawEmotionOverlay(SIZE);
      _emotionTimer--;
    }

    // Glow ring (pulses when speaking)
    drawGlowRing(SIZE);
  };

  draw();
}

function updateBlink(frame) {
  _blinkTimer++;
  // Blink every 3-5 seconds randomly
  const blinkInterval = 180 + Math.random() * 120;
  if (_blinkTimer > blinkInterval) {
    _blinkState = 1;
    _blinkTimer = 0;
  }
  if (_blinkState === 1 && _blinkTimer > 4) _blinkState = 2;
  if (_blinkState === 2 && _blinkTimer > 6) _blinkState = 3;
  if (_blinkState === 3 && _blinkTimer > 10) { _blinkState = 0; _blinkTimer = 0; }
}

function drawAvatarPhoto(SIZE) {
  _ctx.save();
  // Circular clip
  _ctx.beginPath();
  _ctx.arc(SIZE / 2, SIZE / 2 + _bobOffset, SIZE / 2 - 4, 0, Math.PI * 2);
  _ctx.clip();

  // Draw the photo
  _ctx.drawImage(_img, 0, _bobOffset, SIZE, SIZE);
  _ctx.restore();
}

function drawMouthOverlay(SIZE) {
  // Mouth is roughly 60-70% down the face
  const mouthY = SIZE * 0.72 + _bobOffset;
  const mouthX = SIZE / 2;
  const openAmount = _amplitude * 14; // max 14px open
  const mouthW = SIZE * 0.18;

  _ctx.save();
  // Clip to circle
  _ctx.beginPath();
  _ctx.arc(SIZE / 2, SIZE / 2 + _bobOffset, SIZE / 2 - 4, 0, Math.PI * 2);
  _ctx.clip();

  // Dark mouth interior
  _ctx.fillStyle = 'rgba(40, 20, 20, 0.75)';
  _ctx.beginPath();
  _ctx.ellipse(mouthX, mouthY + openAmount / 2, mouthW / 2, openAmount / 2 + 2, 0, 0, Math.PI * 2);
  _ctx.fill();

  // Lip outline (subtle)
  _ctx.strokeStyle = 'rgba(180, 100, 100, 0.5)';
  _ctx.lineWidth = 2;
  _ctx.beginPath();
  _ctx.ellipse(mouthX, mouthY, mouthW / 2, 3 + openAmount * 0.3, 0, 0, Math.PI);
  _ctx.stroke();

  _ctx.restore();
}

function drawBlinkOverlay(SIZE) {
  if (_blinkState === 0) return;
  const eyeY = SIZE * 0.42 + _bobOffset;
  const eyeOffsetX = SIZE * 0.14;
  const eyeW = SIZE * 0.1;

  let closedRatio = 0;
  if (_blinkState === 1) closedRatio = 0.5;
  if (_blinkState === 2) closedRatio = 1.0;
  if (_blinkState === 3) closedRatio = 0.5;

  _ctx.save();
  _ctx.beginPath();
  _ctx.arc(SIZE / 2, SIZE / 2 + _bobOffset, SIZE / 2 - 4, 0, Math.PI * 2);
  _ctx.clip();

  // Sample skin color from image and paint eyelid
  _ctx.fillStyle = `rgba(210, 170, 140, ${closedRatio * 0.9})`;
  [-1, 1].forEach(side => {
    const ex = SIZE / 2 + side * eyeOffsetX;
    _ctx.beginPath();
    _ctx.ellipse(ex, eyeY, eyeW / 2, (SIZE * 0.035) * closedRatio, 0, 0, Math.PI * 2);
    _ctx.fill();
  });
  _ctx.restore();
}

function drawEmotionOverlay(SIZE) {
  const alpha = Math.min(1, _emotionTimer / 20);
  const emotionMap = {
    happy: '😊',
    thinking: '🤔',
    encouraging: '⭐',
    correct: '✅',
    celebrate: '🎉'
  };
  const emoji = emotionMap[_emotion] || '';
  if (!emoji) return;

  _ctx.save();
  _ctx.globalAlpha = alpha;
  _ctx.font = `${SIZE * 0.2}px serif`;
  _ctx.textAlign = 'center';
  _ctx.fillText(emoji, SIZE * 0.8, SIZE * 0.2 + _bobOffset);
  _ctx.restore();
}

function drawGlowRing(SIZE) {
  const isSpeaking = _amplitude > 0.05;
  const glowIntensity = isSpeaking ? 0.6 + _amplitude * 0.4 : 0.3;

  const gradient = _ctx.createRadialGradient(
    SIZE / 2, SIZE / 2, SIZE / 2 - 8,
    SIZE / 2, SIZE / 2, SIZE / 2 + 2
  );
  gradient.addColorStop(0, `rgba(108, 99, 255, 0)`);
  gradient.addColorStop(0.7, `rgba(108, 99, 255, ${glowIntensity * 0.4})`);
  gradient.addColorStop(1, `rgba(108, 99, 255, ${glowIntensity})`);

  _ctx.beginPath();
  _ctx.arc(SIZE / 2, SIZE / 2 + _bobOffset, SIZE / 2 - 2, 0, Math.PI * 2);
  _ctx.strokeStyle = gradient;
  _ctx.lineWidth = isSpeaking ? 4 : 2;
  _ctx.stroke();
}

// ─── Placeholder Avatar (when no photo) ──────────────────────────────────────

function drawPlaceholderAvatar() {
  if (!_canvas) return;
  const SIZE = _canvas.width;
  _ctx.clearRect(0, 0, SIZE, SIZE);

  // Background circle
  const grad = _ctx.createRadialGradient(SIZE/2, SIZE/2, 0, SIZE/2, SIZE/2, SIZE/2);
  grad.addColorStop(0, '#6c63ff');
  grad.addColorStop(1, '#3d3580');
  _ctx.beginPath();
  _ctx.arc(SIZE/2, SIZE/2, SIZE/2 - 2, 0, Math.PI * 2);
  _ctx.fillStyle = grad;
  _ctx.fill();

  // "P" for Priya
  _ctx.fillStyle = 'rgba(255,255,255,0.9)';
  _ctx.font = `bold ${SIZE * 0.45}px serif`;
  _ctx.textAlign = 'center';
  _ctx.textBaseline = 'middle';
  _ctx.fillText('ప్రి', SIZE/2, SIZE/2);

  // Telugu text below
  _ctx.font = `${SIZE * 0.12}px serif`;
  _ctx.fillStyle = 'rgba(255,255,255,0.6)';
  _ctx.fillText('ప్రియ', SIZE/2, SIZE * 0.78);
}

// ─── Animated speaking for placeholder ───────────────────────────────────────

export function animatePlaceholderSpeaking(canvasEl, amplitude) {
  if (!canvasEl) return;
  const ctx = canvasEl.getContext('2d');
  const SIZE = canvasEl.width;

  ctx.clearRect(0, 0, SIZE, SIZE);

  const grad = ctx.createRadialGradient(SIZE/2, SIZE/2, 0, SIZE/2, SIZE/2, SIZE/2);
  const glow = 0.5 + amplitude * 0.5;
  grad.addColorStop(0, `rgba(108, 99, 255, ${glow})`);
  grad.addColorStop(1, '#1a1035');

  ctx.beginPath();
  ctx.arc(SIZE/2, SIZE/2, SIZE/2 - 2, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.fillStyle = 'white';
  ctx.font = `bold ${SIZE * 0.45}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ప్రి', SIZE/2, SIZE/2 - amplitude * 3);

  // Mouth indicator
  ctx.beginPath();
  ctx.ellipse(SIZE/2, SIZE * 0.72, SIZE * 0.1, amplitude * 10 + 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fill();
}
