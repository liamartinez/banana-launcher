// Banana Launcher — Web recreation of the 2011 Processing version
// Original: Fixed-Length-of-Time--Banana-Launcher-- by Lia Martinez

const FPS = 29.97;
const FRAME_MARKERS = [5, 32, 60, 116, 146, 175, 206, 233];
const NUM_BANANAS = FRAME_MARKERS.length;

// Minimum drag distance (px) to register as a pull-back
const DRAG_THRESHOLD = 20;

const video = document.getElementById('video');
const overlay = document.getElementById('overlay');
const handle = document.getElementById('handle');
const status = document.getElementById('status');

// Audio pools
const babaAudio = [];
const nanaAudio = [];

// State
let currentBanana = 0;
let isDragging = false;
let dragStartY = 0;
let dragDistance = 0;
let babaPlaying = false;
let videoPlaying = false;
let assetsLoaded = false;

// --- Asset loading ---

function loadAudio(src) {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = src;
    audio.addEventListener('canplaythrough', () => resolve(audio), { once: true });
    audio.addEventListener('error', reject, { once: true });
    // Kick off load
    audio.load();
  });
}

async function loadAllAssets() {
  status.textContent = 'loading…';

  const promises = [];

  for (let i = 0; i < NUM_BANANAS; i++) {
    promises.push(
      loadAudio(`assets/baba_${i}.mp3`).then(a => { babaAudio[i] = a; }),
      loadAudio(`assets/nana_${i}.mp3`).then(a => { nanaAudio[i] = a; })
    );
  }

  // Wait for video too
  promises.push(new Promise((resolve, reject) => {
    if (video.readyState >= 3) return resolve();
    video.addEventListener('canplaythrough', resolve, { once: true });
    video.addEventListener('error', reject, { once: true });
  }));

  await Promise.all(promises);

  // Seek to first frame
  seekToFrame(FRAME_MARKERS[0]);
  assetsLoaded = true;
  status.textContent = 'pull back to launch';
}

// --- Video frame control ---

function frameToTime(frame) {
  return (frame + 0.5) / FPS;
}

function seekToFrame(frame) {
  video.currentTime = frameToTime(frame);
}

function currentFrame() {
  return Math.round(video.currentTime * FPS);
}

// --- Audio control ---

function playBaba() {
  if (babaPlaying) return;
  const audio = babaAudio[currentBanana];
  if (!audio) return;
  audio.currentTime = 0;
  audio.loop = true;
  audio.play().catch(() => {});
  babaPlaying = true;
}

function stopBaba() {
  const audio = babaAudio[currentBanana];
  if (!audio) return;
  audio.pause();
  audio.currentTime = 0;
  audio.loop = false;
  babaPlaying = false;
}

function playNana() {
  const audio = nanaAudio[currentBanana];
  if (!audio) return;
  audio.currentTime = 0;
  audio.play().catch(() => {});
}

// --- Launch sequence ---

function launch() {
  stopBaba();
  playNana();

  // Play video from current marker toward next marker
  const nextBanana = (currentBanana + 1) % NUM_BANANAS;
  const endFrame = (currentBanana < NUM_BANANAS - 1)
    ? FRAME_MARKERS[nextBanana]
    : Math.round(video.duration * FPS);

  const endTime = frameToTime(endFrame);

  // Remove any previous listener
  video.removeEventListener('timeupdate', video._onTimeUpdate);

  function onTimeUpdate() {
    if (video.currentTime >= endTime - 0.05) {
      video.pause();
      video.removeEventListener('timeupdate', onTimeUpdate);
      videoPlaying = false;
      currentBanana = nextBanana;

      if (currentBanana === 0) {
        seekToFrame(FRAME_MARKERS[0]);
      }
      updateStatus();
    }
  }

  video._onTimeUpdate = onTimeUpdate;
  video.addEventListener('timeupdate', onTimeUpdate);

  seekToFrame(FRAME_MARKERS[currentBanana]);
  videoPlaying = true;

  // Play — either after seek completes or immediately if already at position
  const targetTime = frameToTime(FRAME_MARKERS[currentBanana]);
  if (Math.abs(video.currentTime - targetTime) < 0.05) {
    video.play();
  } else {
    video.addEventListener('seeked', function onSeeked() {
      video.removeEventListener('seeked', onSeeked);
      video.play();
    }, { once: true });
  }
}

function updateStatus() {
  if (!assetsLoaded) return;
  status.textContent = `${currentBanana + 1} / ${NUM_BANANAS} — pull back to launch`;
}

// --- Input handling ---

// Drag zone: bottom 30% of the screen (where the handle lives)
function isInDragZone(e) {
  const y = getY(e);
  return y > window.innerHeight * 0.65;
}

function getY(e) {
  if (e.touches && e.touches.length > 0) return e.touches[0].clientY;
  return e.clientY;
}

function onDragStart(e) {
  if (!e.isTrusted) return;
  if (!assetsLoaded || videoPlaying) return;
  if (!isInDragZone(e)) return;
  e.preventDefault();
  isDragging = true;
  dragStartY = getY(e);
  dragDistance = 0;
  overlay.classList.add('dragging');
}

function onDragMove(e) {
  if (!isDragging) return;
  e.preventDefault();

  const y = getY(e);
  // Positive dragDistance = pulling down (back)
  dragDistance = y - dragStartY;

  // Update handle position
  if (dragDistance > 0) {
    handle.style.transform = `translateX(-50%) translateY(${Math.min(dragDistance * 0.5, 80)}px)`;
    handle.classList.add('active');

    // Start baba audio once past threshold
    if (dragDistance > DRAG_THRESHOLD && !babaPlaying) {
      playBaba();
      status.textContent = 'baaaa…';
    }
  } else {
    handle.style.transform = 'translateX(-50%)';
    handle.classList.remove('active');
    if (babaPlaying) stopBaba();
  }
}

function onDragEnd(e) {
  if (!isDragging) return;
  isDragging = false;
  overlay.classList.remove('dragging');

  // Reset handle
  handle.style.transform = 'translateX(-50%)';
  handle.classList.remove('active');

  // If pulled back far enough, launch
  if (dragDistance > DRAG_THRESHOLD) {
    launch();
  } else {
    stopBaba();
    updateStatus();
  }

  dragDistance = 0;
}

// --- Event listeners ---

// Mouse
overlay.addEventListener('mousedown', onDragStart);
window.addEventListener('mousemove', onDragMove);
window.addEventListener('mouseup', onDragEnd);

// Touch
overlay.addEventListener('touchstart', onDragStart, { passive: false });
window.addEventListener('touchmove', onDragMove, { passive: false });
window.addEventListener('touchend', onDragEnd);

// Prevent context menu on long press
overlay.addEventListener('contextmenu', e => e.preventDefault());

// --- Init ---

loadAllAssets().then(() => {
  updateStatus();
}).catch(err => {
  console.error('Failed to load assets:', err);
  status.textContent = 'failed to load assets';
});

// --- Web Serial API hook (for future Arduino connection) ---
// Uncomment and wire up when hardware is ready:
//
// async function connectArduino() {
//   const port = await navigator.serial.requestPort();
//   await port.open({ baudRate: 9600 });
//   const reader = port.readable.getReader();
//   let lastByte = 0;
//   while (true) {
//     const { value, done } = await reader.read();
//     if (done) break;
//     for (const byte of value) {
//       if (byte === 1 && lastByte === 0) {
//         // Button pressed — start baba
//         playBaba();
//       } else if (byte === 0 && lastByte === 1) {
//         // Button released — launch
//         stopBaba();
//         playNana();
//         launch();
//       }
//       lastByte = byte;
//     }
//   }
// }
