export function lightsSolution(board, size) {
  const count = size * size;
  const blank = (1 << count) - 1;
  const matrix = board.map((lit, index) => {
    const r = Math.floor(index / size), c = index % size;
    let mask = (1 << index) | (Number(lit) << count);
    if (r) mask |= 1 << (index - size);
    if (r + 1 < size) mask |= 1 << (index + size);
    if (c) mask |= 1 << (index - 1);
    if (c + 1 < size) mask |= 1 << (index + 1);
    return mask;
  });
  const pivots = [];
  for (let col = 0; col < count; col++) {
    const bit = 1 << col;
    const row = pivots.length;
    const candidate = matrix.findIndex((mask, index) => index >= row && mask & bit);
    if (candidate < 0) continue;
    [matrix[row], matrix[candidate]] = [matrix[candidate], matrix[row]];
    for (let i = 0; i < count; i++) if (i !== row && matrix[i] & bit) matrix[i] ^= matrix[row];
    pivots.push(col);
  }
  if (matrix.some(mask => !(mask & blank) && mask >> count)) return undefined;
  return pivots.filter((_, row) => matrix[row] >> count);
}
