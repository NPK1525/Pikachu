/**
 * pathfinding.js – Thuật toán tìm đường nối Onet (tối ưu)
 *
 * Luật: Hai ô giống nhau có thể nối nếu tồn tại đường đi
 * chỉ gồm các đoạn ngang/dọc, qua ô trống (grid = 0),
 * và số lần gấp khúc (turn) ≤ 2.
 *
 * Tối ưu: dùng parent-map thay vì copy path[] cho mỗi node BFS
 * → tránh O(n²) allocation, giảm GC pressure đáng kể.
 */

const DIR = [
  [-1, 0],  // lên
  [ 1, 0],  // xuống
  [ 0,-1],  // trái
  [ 0, 1],  // phải
];

const MAX_TURNS = 2;

/**
 * Kiểm tra ô (r,c) có thể đi qua không
 * (trống hoặc là ô đích)
 */
function isPassable(grid, r, c, tr, tc, totalRows, totalCols) {
  if (r < 0 || r >= totalRows || c < 0 || c >= totalCols) return false;
  if (r === tr && c === tc) return true;  // ô đích luôn đi được
  return grid[r][c] === 0;
}

/**
 * Reconstruct path từ parentMap
 * @param {Map} parentMap  key: stateKey, value: { r,c,dir,turns,parentKey }
 * @param {string} endKey
 * @returns {Array<{r,c}>}
 */
function reconstructPath(parentMap, endKey) {
  const path = [];
  let key = endKey;
  while (key !== null) {
    const node = parentMap.get(key);
    path.push({ r: node.r, c: node.c });
    key = node.parentKey;
  }
  return path.reverse();
}

/**
 * Tìm đường nối từ (r1,c1) -> (r2,c2)
 * @param {number[][]} grid
 * @param {number} r1,c1,r2,c2
 * @param {number} totalRows, totalCols
 * @returns {Array<{r,c}>|null}
 */
function findPath(grid, r1, c1, r2, c2, totalRows, totalCols) {
  if (r1 === r2 && c1 === c2) return null;
  if (grid[r1][c1] !== grid[r2][c2]) return null;

  // State key: "r,c,dir,turns"  (dir: -1=start, 0-3=direction)
  const stateKey = (r, c, dir, turns) => `${r},${c},${dir},${turns}`;

  // parentMap: stateKey -> { r, c, dir, turns, parentKey }
  const parentMap = new Map();
  const visited   = new Set();

  // Queue: array of [r, c, dir, turns]
  const queue = [];
  const startKey = stateKey(r1, c1, -1, 0);
  parentMap.set(startKey, { r: r1, c: c1, dir: -1, turns: 0, parentKey: null });
  queue.push([r1, c1, -1, 0, startKey]);

  let head = 0;
  while (head < queue.length) {
    const [r, c, dir, turns, curKey] = queue[head++];

    for (let d = 0; d < 4; d++) {
      const nr = r + DIR[d][0];
      const nc = c + DIR[d][1];

      if (!isPassable(grid, nr, nc, r2, c2, totalRows, totalCols)) continue;

      const newTurns = (dir === -1 || dir === d) ? turns : turns + 1;
      if (newTurns > MAX_TURNS) continue;

      const nKey = stateKey(nr, nc, d, newTurns);
      if (visited.has(nKey)) continue;
      visited.add(nKey);

      parentMap.set(nKey, { r: nr, c: nc, dir: d, turns: newTurns, parentKey: curKey });

      if (nr === r2 && nc === c2) {
        return reconstructPath(parentMap, nKey);  // 🎉 tìm thấy
      }

      queue.push([nr, nc, d, newTurns, nKey]);
    }
  }

  return null;  // không tìm được
}
