/**
 * ui.js – Vẽ giao diện board, xử lý click tile, vẽ đường nối
 */

class UI {
  /**
   * @param {Board} board
   * @param {Function} onMatch  callback(r1,c1,r2,c2,path)
   * @param {Function} onResetCombo
   */
  constructor(board, onMatch, onResetCombo) {
    this.board     = board;
    this.onMatch   = onMatch;
    this.onResetCombo = onResetCombo;
    this.selected  = null;  // {r, c, el}
    this.tileSize  = this._computeTileSize();
    this.gap       = 4;
    this.boardEl   = document.getElementById('board');
    this.canvas    = document.getElementById('path-canvas');
    this.tileEls   = {};   // key: "r,c" -> HTMLElement

    this._render();
  }

  /** Tính kích thước tile theo viewport */
  _computeTileSize() {
    const maxW = Math.min(window.innerWidth  - 40, 780);
    const maxH = Math.min(window.innerHeight - 120, 700);
    const byW  = Math.floor((maxW - 40) / this.board.cols) - 4;
    const byH  = Math.floor((maxH - 40) / this.board.rows) - 4;
    return Math.max(36, Math.min(byW, byH, 64));
  }

  /** Vẽ toàn bộ lưới */
  _render() {
    const { board, boardEl, tileSize, gap } = this;
    boardEl.style.gridTemplateColumns = `repeat(${board.cols}, ${tileSize}px)`;
    boardEl.style.setProperty('--tile-size', tileSize + 'px');
    boardEl.style.setProperty('--gap', gap + 'px');
    boardEl.innerHTML = '';
    this.tileEls = {};

    for (let r = 1; r <= board.rows; r++) {
      for (let c = 1; c <= board.cols; c++) {
        const type = board.grid[r][c];
        const tile = el('div', 'tile');
        tile.id = `tile-${r}-${c}`;
        const icon = el('span', 'tile-emoji');
        icon.textContent = type ? TILE_ICONS[type - 1] : '';
        tile.appendChild(icon);

        // Background color per type
        if (type) {
          const hue = ((type - 1) * 37) % 360;
          tile.style.background = `linear-gradient(135deg, hsl(${hue},65%,40%), hsl(${(hue+30)%360},60%,30%))`;
        } else {
          tile.classList.add('empty');
        }

        tile.addEventListener('click', () => this._onTileClick(r, c, tile));
        boardEl.appendChild(tile);
        this.tileEls[`${r},${c}`] = tile;
      }
    }

    // Cài canvas overlay
    this._resizeCanvas();
  }

  /** Resize canvas khớp với board */
  _resizeCanvas() {
    const rect = this.boardEl.getBoundingClientRect();
    const parentRect = this.boardEl.parentElement.getBoundingClientRect();
    
    this.canvas.width  = rect.width;
    this.canvas.height = rect.height;
    
    // Vị trí canvas so với parent (.board-wrapper)
    this.canvas.style.top  = (rect.top - parentRect.top) + 'px';
    this.canvas.style.left = (rect.left - parentRect.left) + 'px';
    this.canvas.style.width  = rect.width  + 'px';
    this.canvas.style.height = rect.height + 'px';
  }

  /** Handle tile click */
  _onTileClick(r, c, tileEl) {
    const { board } = this;
    if (board.grid[r][c] === 0) return;  // ô trống
    SFX.click();

    // Nếu click lại ô đang chọn -> bỏ chọn
    if (this.selected && this.selected.r === r && this.selected.c === c) {
      tileEl.classList.remove('selected');
      this.selected = null;
      return;
    }

    if (!this.selected) {
      // Chọn lần đầu
      tileEl.classList.add('selected');
      this.selected = { r, c, el: tileEl };
    } else {
      // Chọn lần hai -> kiểm tra
      const { r: r1, c: c1, el: el1 } = this.selected;
      const r2 = r, c2 = c;

      if (board.grid[r1][c1] === board.grid[r2][c2]) {
        // Cùng loại -> tìm đường
        const path = findPath(
          board.grid, r1, c1, r2, c2,
          board.totalRows, board.totalCols
        );
        if (path) {
          this.onMatch(r1, c1, r2, c2, path);
          return;
        }
      }

      // Không hợp lệ -> bỏ chọn cũ, chọn cái mới
      el1.classList.remove('selected');
      tileEl.classList.add('selected');
      this.selected = { r, c, el: tileEl };
      
      this.onResetCombo(); // Reset combo khi chọn sai
      showToast('⚡ Không thể nối!', 900);
    }
  }

  /**
   * Thực hiện animation match và xóa 2 ô
   * @param {number} r1,c1,r2,c2
   * @param {Array<{r,c}>} path
   * @param {number} combo
   */
  doMatch(r1, c1, r2, c2, path, combo = 1) {
    // Bỏ selected
    if (this.selected) {
      this.selected.el.classList.remove('selected');
      this.selected = null;
    }

    // Vẽ đường nối
    this._drawPath(path);
    SFX.match(combo);
    this._spawnParticles(r1, c1, r2, c2, combo);

    // Animation match và xóa
    const t1 = this.tileEls[`${r1},${c1}`];
    const t2 = this.tileEls[`${r2},${c2}`];

    setTimeout(() => {
      [t1, t2].forEach(t => {
        t.classList.add('matched');
        t.addEventListener('animationend', () => {
          t.classList.remove('matched');
          t.classList.add('empty');
          t.querySelector('.tile-emoji').textContent = '';
          t.style.background = '';
        }, { once: true });
      });
      this._clearPath();
    }, 350);
  }

  /**
   * Vẽ đường nối lên canvas
   * @param {Array<{r,c}>} path  mảng tọa độ (trong grid có padding)
   */
  _drawPath(path) {
    const ctx  = this.canvas.getContext('2d');
    const ts   = this.tileSize;
    const gap  = this.gap;
    const pad  = 16;  // boardEl padding

    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Chuyển grid coords (với padding=1) -> pixel trên canvas
    const toPixel = ({ r, c }) => ({
      x: pad + (c - 1) * (ts + gap) + ts / 2,
      y: pad + (r - 1) * (ts + gap) + ts / 2,
    });

    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255,215,0,0.85)';
    ctx.lineWidth   = 4;
    ctx.lineCap     = 'round';
    ctx.lineJoin    = 'round';
    ctx.shadowColor = 'rgba(255,215,0,0.6)';
    ctx.shadowBlur  = 12;

    const first = toPixel(path[0]);
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < path.length; i++) {
      const p = toPixel(path[i]);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  /** Xóa đường nối trên canvas */
  _clearPath() {
    const ctx = this.canvas.getContext('2d');
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Làm nổi bật 2 ô gợi ý */
  flashHint(r1, c1, r2, c2, path) {
    [this.tileEls[`${r1},${c1}`], this.tileEls[`${r2},${c2}`]].forEach(t => {
      t.classList.add('hint-flash');
      t.addEventListener('animationend', () => t.classList.remove('hint-flash'), { once: true });
    });
    this._drawPath(path);
    setTimeout(() => this._clearPath(), 2000);
  }

  /** Cập nhật lại tile (vd sau shuffle) */
  refresh() {
    const { board, tileEls } = this;
    for (let r = 1; r <= board.rows; r++) {
      for (let c = 1; c <= board.cols; c++) {
        const tEl = tileEls[`${r},${c}`];
        const type = board.grid[r][c];
        if (type === 0) {
          tEl.classList.add('empty');
          tEl.querySelector('.tile-emoji').textContent = '';
          tEl.style.background = '';
        } else {
          tEl.classList.remove('empty');
          tEl.querySelector('.tile-emoji').textContent = TILE_ICONS[type - 1];
          const hue = ((type - 1) * 37) % 360;
          tEl.style.background = `linear-gradient(135deg, hsl(${hue},65%,40%), hsl(${(hue+30)%360},60%,30%))`;
        }
      }
    }
    // Bỏ selected nếu có
    if (this.selected) {
      this.selected.el.classList.remove('selected');
      this.selected = null;
    }
  }

  /** Tạo particle bay ra khi match */
  _spawnParticles(r1, c1, r2, c2, combo = 1) {
    const level = Math.min(5, combo);
    const wrapper = this.boardEl.parentElement;
    const wRect   = wrapper.getBoundingClientRect();
    const COLORS  = ['#FFD700','#FF6B6B','#6BCB77','#4D96FF','#CC5DE8','#FF922B','#63E6BE'];

    // Số lượng particle tăng theo combo
    const count = 10 + (level - 1) * 10;

    [[r1, c1], [r2, c2]].forEach(([r, c]) => {
      const rect = this.tileEls[`${r},${c}`].getBoundingClientRect();
      const cx = rect.left + rect.width  / 2 - wRect.left;
      const cy = rect.top  + rect.height / 2 - wRect.top;

      for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        const angle = Math.random() * Math.PI * 2;
        // Tốc độ bay xa hơn theo combo
        const dist  = (30 + Math.random() * 55) * (1 + (level - 1) * 0.2);
        const size  = 4 + Math.random() * 6;
        p.style.cssText = [
          `left:${cx}px`, `top:${cy}px`,
          `--dx:${Math.cos(angle) * dist}px`,
          `--dy:${Math.sin(angle) * dist}px`,
          `background:${COLORS[Math.floor(Math.random() * COLORS.length)]}`,
          `width:${size}px`, `height:${size}px`,
          `animation-duration:${0.4 + Math.random() * 0.35}s`,
        ].join(';');
        wrapper.appendChild(p);
        p.addEventListener('animationend', () => p.remove(), { once: true });
      }
    });
  }
}
