/**
 * board.js – Quản lý dữ liệu lưới (ma trận) game
 *
 * Ma trận grid[row][col] chứa:
 *   - số nguyên > 0  : icon type
 *   - 0              : ô trống (đã xóa)
 *
 * Board có thêm 1 viền thêm (padding=1) ở 4 phía toàn 0
 * để thuật toán tìm đường có thể đi đường vòng ra ngoài lưới.
 */

const BOARD_CONFIG = {
  easy:   { rows: 8,  cols: 8,  time: 150 },
  medium: { rows: 10, cols: 10, time: 200 },
  hard:   { rows: 12, cols: 12, time: 240 },
};

// Danh sách emoji làm icon tiles
const TILE_ICONS = [
  '⚡','🔥','💧','🌿','🌙','⭐','🍎','🍊',
  '🍋','🍇','🦋','🐸','🐱','🐶','🐰','🐼',
  '🦊','🐯','🦁','🐮','🐷','🐨','🐻','🦄',
  '🌸','🌺','🌻','🌷','🍀','🌵','🎈','🎀',
];

class Board {
  /**
   * @param {string} difficulty 'easy'|'medium'|'hard'
   */
  constructor(difficulty = 'easy') {
    const cfg = BOARD_CONFIG[difficulty];
    this.rows     = cfg.rows;
    this.cols     = cfg.cols;
    this.maxTime  = cfg.time;

    // Kích thước thực gồm 1 viền padding 0 ở bốn phía
    this.totalRows = this.rows + 2;
    this.totalCols = this.cols + 2;

    this.remainCount = 0;  // đếm số ô còn lại (O(1) isEmpty)
    this.grid = [];
    this._generate();
  }

  /** Sinh lưới mới */
  _generate() {
    const { rows, cols } = this;
    const numTypes = Math.min(TILE_ICONS.length, Math.floor((rows * cols) / 2));
    const numPairs = (rows * cols) / 2;   // luôn chẵn (8*8=64->32 cặp)

    // Tạo danh sách icon (đủ numPairs cặp)
    let icons = [];
    for (let i = 0; i < numPairs; i++) {
      const t = (i % numTypes) + 1;
      icons.push(t, t);           // mỗi kiểu 2 ô
    }
    shuffle(icons);

    // Khởi tạo grid totalRows x totalCols = 0
    this.grid = Array.from({ length: this.totalRows }, () =>
      new Array(this.totalCols).fill(0)
    );

    // Điền vào vùng trong (1..rows, 1..cols)
    let idx = 0;
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        this.grid[r][c] = icons[idx++];
      }
    }
    this.remainCount = rows * cols;
  }

  /** 
   * Xáo trộn các ô chưa xóa 
   * @param {Function} canConnect (optional) Nếu truyền vào sẽ đảm bảo sau khi xáo có ít nhất 1 nước đi
   */
  shuffle(canConnect) {
    const cells = this.getFilledCells();
    if (cells.length < 2) return;
    
    const vals  = cells.map(([r, c]) => this.grid[r][c]);
    
    let attempts = 0;
    while (attempts < 20) { // Thử tối đa 20 lần để tránh loop vô tận
      shuffle(vals);
      cells.forEach(([r, c], i) => { this.grid[r][c] = vals[i]; });
      
      // Nếu không yêu cầu kiểm tra hoặc đã tìm thấy nước đi thì dừng
      if (!canConnect || this.hasAnyMove(canConnect)) break;
      attempts++;
    }
  }

  /** Xóa ô */
  clear(r, c) {
    if (this.grid[r][c] !== 0) {
      this.grid[r][c] = 0;
      this.remainCount--;
    }
  }

  /** Lấy danh sách tọa độ ô còn hình */
  getFilledCells() {
    const res = [];
    for (let r = 1; r <= this.rows; r++)
      for (let c = 1; c <= this.cols; c++)
        if (this.grid[r][c] !== 0) res.push([r, c]);
    return res;
  }

  /** Kiểm tra board đã xong chưa – O(1) */
  isEmpty() {
    return this.remainCount === 0;
  }

  /**
   * Tìm một cặp ô có thể nối được (dùng cho gợi ý)
   * Shuffle thứ tự để hint không luôn trả góc trên trái
   * @param {Function} canConnect (r1,c1,r2,c2) => path|null
   * @returns {Array|null} [r1,c1,r2,c2,path] hoặc null
   */
  findHint(canConnect) {
    const filled = this.getFilledCells();
    shuffle(filled);  // ngẫu nhiên hóa để gợi ý không bị đoán trước
    for (let i = 0; i < filled.length; i++) {
      for (let j = i + 1; j < filled.length; j++) {
        const [r1, c1] = filled[i];
        const [r2, c2] = filled[j];
        if (this.grid[r1][c1] === this.grid[r2][c2]) {
          const path = canConnect(r1, c1, r2, c2);
          if (path) return [r1, c1, r2, c2, path];
        }
      }
    }
    return null;
  }

  /**
   * Kiểm tra còn nước đi không
   * @param {Function} canConnect
   */
  hasAnyMove(canConnect) {
    return this.findHint(canConnect) !== null;
  }
}
