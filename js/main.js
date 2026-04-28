/**
 * main.js – Điều phối toàn bộ game
 *
 * Phụ thuộc (đã load trước):
 *   utils.js, board.js, pathfinding.js, ui.js
 */

/* =========================================================
   STATE
   ========================================================= */
let board      = null;
let ui         = null;
let difficulty = 'easy';
let score      = 0;
let timeLeft   = 0;
let timerID    = null;
let shufflesLeft = 3;
let hintsLeft    = 3;
let combo        = 0;
let comboTimerID = null;
let bestScore    = parseInt(localStorage.getItem('pika-best-score')) || 0;

/* =========================================================
   HUD ELEMENTS
   ========================================================= */
const hudTimer  = document.getElementById('hud-timer');
const hudScore  = document.getElementById('hud-score');
const hudRemain = document.getElementById('hud-remain');
const hudCombo  = document.getElementById('hud-combo');
const hudBest   = document.getElementById('menu-best-score');

/* =========================================================
   MENU SCREEN
   ========================================================= */
document.getElementById('btn-new-game').addEventListener('click', startGame);

document.getElementById('btn-how-to').addEventListener('click', () => {
  showScreen('screen-howto');
});

document.getElementById('btn-back').addEventListener('click', () => {
  showScreen('screen-menu');
});

// Difficulty buttons
document.querySelectorAll('.diff-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    difficulty = btn.dataset.diff;
  });
});

/* =========================================================
   IN-GAME BUTTONS
   ========================================================= */
document.getElementById('btn-shuffle').addEventListener('click', doShuffle);
document.getElementById('btn-hint').addEventListener('click', doHint);
document.getElementById('btn-mute').addEventListener('click', toggleMute);
document.getElementById('btn-mute-menu').addEventListener('click', toggleMute);

function toggleMute() {
  const isMuted = SFX.toggleMute();
  const txt = isMuted ? '🔇 Nhạc' : '🔊 Nhạc';
  document.getElementById('btn-mute').textContent = txt;
  document.getElementById('btn-mute-menu').textContent = txt;
}

// Phát nhạc ngay khi có tương tác đầu tiên (Click, Phím, hoặc Chạm)
const initAudio = async () => {
  await SFX.startBGM();
  ['click', 'keydown', 'mousedown', 'touchstart'].forEach(type => 
    document.removeEventListener(type, initAudio)
  );
};
['click', 'keydown', 'mousedown', 'touchstart'].forEach(type => 
  document.addEventListener(type, initAudio)
);

document.getElementById('btn-menu').addEventListener('click', () => {
  stopTimer();
  showScreen('screen-menu');
});

/* =========================================================
   RESULT BUTTONS
   ========================================================= */
document.getElementById('btn-play-again').addEventListener('click', startGame);
document.getElementById('btn-to-menu').addEventListener('click', () => {
  showScreen('screen-menu');
});

/* =========================================================
   INITIALIZE
   ========================================================= */
updateBestScoreDisplay();

/* =========================================================
   GAME LOGIC
   ========================================================= */
function startGame() {
  stopTimer();
  score = 0;
  combo = 0;
  clearTimeout(comboTimerID);
  shufflesLeft = 3;
  hintsLeft    = 3;

  board = new Board(difficulty);
  ui    = new UI(board, handleMatch, resetCombo);

  timeLeft = board.maxTime;
  updateHUD();
  updateComboHUD();
  updateHintBtn();
  updateShuffleBtn();
  showScreen('screen-game');
  SFX.startBGM();

  // Đợi giao diện render xong rồi mới resize canvas
  requestAnimationFrame(() => {
    ui._resizeCanvas();
    startTimer();
  });
}

/** Xử lý khi 2 ô khớp nhau */
function handleMatch(r1, c1, r2, c2, path) {
  // Xóa trên board trước
  board.clear(r1, c1);
  board.clear(r2, c2);

  // Cộng điểm & Combo
  combo++;
  const level = Math.min(5, combo);
  const comboMult = 1 + (level - 1) * 0.1;
  const basePoints = 10 + Math.floor(timeLeft / 10);
  score += Math.floor(basePoints * comboMult);

  // Animation
  ui.doMatch(r1, c1, r2, c2, path, combo);
  
  startComboTimer();
  updateHUD();
  updateComboHUD();

  // Kiểm tra thắng
  if (board.isEmpty()) {
    stopTimer();
    setTimeout(() => showResult(true), 500);
    return;
  }

  // Kiểm tra hết nước đi
  setTimeout(() => {
    if (!board.hasAnyMove(canConnect)) {
      autoShuffle();
    }
  }, 500);
}

/** Reset combo khi click sai hoặc để lâu (thường gọi từ UI) */
function resetCombo() {
  combo = 0;
  clearTimeout(comboTimerID);
  updateComboHUD();
}

/** Bắt đầu đếm ngược 5 giây để giữ combo */
function startComboTimer() {
  clearTimeout(comboTimerID);
  if (combo <= 0) return;
  
  comboTimerID = setTimeout(() => {
    resetCombo();
  }, 5000);

  // Reset và chạy animation thanh thời gian
  const bar = document.getElementById('combo-bar');
  if (bar) {
    bar.classList.remove('run');
    void bar.offsetWidth; // trigger reflow
    bar.classList.add('run');
  }
}

/** Wrapper canConnect để truyền vào board */
function canConnect(r1, c1, r2, c2) {
  return findPath(board.grid, r1, c1, r2, c2, board.totalRows, board.totalCols);
}

/* =========================================================
   SHUFFLE
   ========================================================= */
function doShuffle() {
  if (shufflesLeft <= 0) {
    SFX.error();
    showToast('❌ Hết lượt xáo trộn!');
    return;
  }
  shufflesLeft--;
  board.shuffle(canConnect);
  SFX.shuffle();
  ui.refresh();
  updateShuffleBtn();
  showToast(`🔀 Xáo trộn! Còn ${shufflesLeft} lượt`);
  updateHUD();
}

function updateShuffleBtn() {
  const btn = document.getElementById('btn-shuffle');
  btn.textContent = `🔀 Xáo (${shufflesLeft})`;
  btn.disabled    = shufflesLeft <= 0;
}

/** Tự động xáo khi hết nước đi */
function autoShuffle() {
  if (board.isEmpty()) return;
  board.shuffle(canConnect);
  ui.refresh();
  showToast('🔀 Tự động xáo! (hết nước đi)', 2000);

  // Nếu vẫn bí sau shuffle thì kết thúc
  if (!board.hasAnyMove(canConnect)) {
    stopTimer();
    setTimeout(() => showResult(false), 1200);
  }
}

/* =========================================================
   HINT
   ========================================================= */
function doHint() {
  if (hintsLeft <= 0) {
    SFX.error();
    showToast('❌ Hết lượt gợi ý!');
    return;
  }
  const hint = board.findHint(canConnect);
  if (!hint) {
    showToast('😥 Không có nước đi nào!');
    return;
  }
  hintsLeft--;
  updateHintBtn();
  SFX.hint();
  const [r1, c1, r2, c2, path] = hint;
  ui.flashHint(r1, c1, r2, c2, path);
  score = Math.max(0, score - 5);  // trừ điểm dùng gợi ý
  showToast(`💡 Gợi ý! Còn ${hintsLeft} lượt`);
  updateHUD();
}

function updateHintBtn() {
  const btn = document.getElementById('btn-hint');
  btn.textContent = `💡 Gợi ý (${hintsLeft})`;
  btn.disabled    = hintsLeft <= 0;
}

/* =========================================================
   TIMER
   ========================================================= */
function startTimer() {
  timerID = setInterval(() => {
    timeLeft--;
    updateHUD();
    if (timeLeft <= 20) hudTimer.classList.add('warning');
    else                 hudTimer.classList.remove('warning');
    if (timeLeft <= 0) {
      stopTimer();
      SFX.gameOver();
      triggerScreenShake();
      setTimeout(() => showResult(false), 650);
    }
  }, 1000);
}

function stopTimer() {
  clearInterval(timerID);
  timerID = null;
}

function triggerScreenShake() {
  const screen = document.getElementById('screen-game');
  screen.classList.add('shake');
  screen.addEventListener('animationend', () => screen.classList.remove('shake'), { once: true });
}

/* =========================================================
   HUD UPDATE
   ========================================================= */
function updateHUD() {
  hudTimer.textContent  = formatTime(timeLeft);
  hudScore.textContent  = score;
  hudRemain.textContent = board ? board.remainCount : 0;
}

function updateComboHUD() {
  if (!hudCombo) return;
  hudCombo.textContent = combo;
  const wrapper = document.getElementById('hud-combo-wrapper');
  const bar = document.getElementById('combo-bar');
  
  if (combo > 1) {
    wrapper.classList.add('active');
  } else {
    wrapper.classList.remove('active');
    if (bar) bar.classList.remove('run');
  }
}

function updateBestScoreDisplay() {
  if (hudBest) {
    hudBest.textContent = `🏆 Kỷ lục: ${bestScore}`;
  }
}

/* =========================================================
   RESULT
   ========================================================= */
function showResult(win) {
  if (win) SFX.win();
  
  // Lưu kỷ lục
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem('pika-best-score', bestScore);
    updateBestScoreDisplay();
    showToast('🎉 Kỷ lục mới!');
  }

  document.getElementById('result-icon').textContent  = win ? '🏆' : '😢';
  document.getElementById('result-title').textContent = win ? 'Chiến thắng!' : 'Thua rồi!';
  document.getElementById('result-msg').textContent   =
    win ? 'Xuất sắc! Bạn đã kết nối tất cả!' : 'Hết thời gian hoặc bí nước đi!';
  document.getElementById('res-score').textContent = score;
  document.getElementById('res-time').textContent  = timeLeft;
  showScreen('screen-result');
}
