/**
 * sound.js – Sound effects via Web Audio API (no external files needed)
 */
const SFX = (() => {
  let ctx = null;
  let bgmNode = null;
  let isMuted = false;

  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  }

  async function ensureAudioContext() {
    const ac = getCtx();
    if (ac.state === 'suspended') {
      await ac.resume();
    }
    return ac;
  }

  function tone({ type = 'sine', freq = 440, vol = 0.25, dur = 0.15, delay = 0 } = {}) {
    try {
      const ac = getCtx();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.type = type;
      const t0 = ac.currentTime + delay;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch (_) {}
  }

  return {
    click()   { tone({ freq: 660, vol: 0.12, dur: 0.06 }); },

    match(combo = 1) {
      const level = Math.min(5, combo);
      // Tăng tần số và âm lượng theo combo
      const freqScale = 1 + (level - 1) * 0.15; // Mỗi bậc tăng 15% tần số
      const volScale  = 1 + (level - 1) * 0.2;  // Mỗi bậc tăng 20% âm lượng
      
      tone({ freq: 523 * freqScale, vol: 0.28 * volScale, dur: 0.18 });
      tone({ freq: 784 * freqScale, vol: 0.28 * volScale, dur: 0.22, delay: 0.12 });
    },

    shuffle() {
      try {
        const ac = getCtx();
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.connect(gain); gain.connect(ac.destination);
        osc.type = 'sawtooth';
        const t0 = ac.currentTime;
        osc.frequency.setValueAtTime(400, t0);
        osc.frequency.exponentialRampToValueAtTime(80, t0 + 0.35);
        gain.gain.setValueAtTime(0.12, t0);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
        osc.start(t0); osc.stop(t0 + 0.4);
      } catch (_) {}
    },

    hint() {
      tone({ freq: 440, vol: 0.18, dur: 0.12 });
      tone({ freq: 554, vol: 0.18, dur: 0.15, delay: 0.1 });
    },

    error()    { tone({ type: 'square', freq: 180, vol: 0.08, dur: 0.12 }); },

    gameOver() {
      tone({ freq: 392, vol: 0.28, dur: 0.22 });
      tone({ freq: 330, vol: 0.28, dur: 0.22, delay: 0.22 });
      tone({ freq: 262, vol: 0.28, dur: 0.40, delay: 0.44 });
    },

    win() {
      [523, 659, 784, 1047].forEach((freq, i) =>
        tone({ freq, vol: 0.28, dur: 0.2, delay: i * 0.13 })
      );
    },

    toggleMute() {
      isMuted = !isMuted;
      if (isMuted) this.stopBGM();
      else if (bgmNode === null) this.startBGM(); // Restart if it was stopped
      return isMuted;
    },

    async startBGM() {
      if (isMuted) return;
      try {
        const ac = await ensureAudioContext();
        if (bgmNode) return;

        const masterGain = ac.createGain();
        masterGain.connect(ac.destination);
        masterGain.gain.setValueAtTime(0, ac.currentTime);
        masterGain.gain.linearRampToValueAtTime(0.08, ac.currentTime + 0.5); // Fade in

        const playNote = (freq, time, dur, type = 'triangle', vol = 0.3) => {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, time);
          g.gain.setValueAtTime(0, time);
          g.gain.linearRampToValueAtTime(vol, time + 0.05);
          g.gain.linearRampToValueAtTime(0, time + dur);
          osc.connect(g); g.connect(masterGain);
          osc.start(time); osc.stop(time + dur);
        };

        // Giai điệu đơn giản (C-E-G-C-B-G-F-E)
        const melody = [261, 329, 392, 523, 493, 392, 349, 329];
        const bass   = [130, 164, 196, 130];
        let step = 0;
        let nextTime = ac.currentTime;
        
        const scheduler = () => {
          while (nextTime < ac.currentTime + 0.1) {
            // Bass mỗi 0.8s
            if (step % 2 === 0) playNote(bass[(step/2) % bass.length], nextTime, 0.7, 'square', 0.15);
            // Melody mỗi 0.4s
            playNote(melody[step % melody.length], nextTime, 0.35, 'triangle', 0.3);
            
            nextTime += 0.4;
            step++;
          }
          if (bgmNode) bgmNode.timer = setTimeout(scheduler, 50);
        };

        bgmNode = { master: masterGain, timer: null };
        scheduler();
        console.log("Procedural BGM started");
      } catch (e) {
        console.error("Procedural BGM Error:", e);
      }
    },

    stopBGM() {
      if (bgmNode) {
        clearTimeout(bgmNode.timer);
        bgmNode.master.gain.exponentialRampToValueAtTime(0.0001, getCtx().currentTime + 0.5);
        const node = bgmNode;
        setTimeout(() => {
          node.master.disconnect();
        }, 600);
        bgmNode = null;
      }
    }
  };
})();
