// 网格吸附档位与循环：快捷键 G / ⇧G 用。
export const GRID_STEPS = [2, 1, 0.5, 0.25, 0.125, 0.0625, 0];

export const GRID_LABELS = {
  2: '1/2',
  1: '1/4',
  0.5: '1/8',
  0.25: '1/16',
  0.125: '1/32',
  0.0625: '1/64',
  0: '自由'
};

export function gridLabel(value) {
  const key = GRID_STEPS.find((step) => Math.abs(step - value) < 1e-9);
  return GRID_LABELS[key ?? 0.25] ?? '1/16';
}

/** 在档位之间前后移动；认不出的值当作 1/16。 */
export function nextGrid(current, direction = 1) {
  const index = GRID_STEPS.findIndex((step) => Math.abs(step - current) < 1e-9);
  const from = index < 0 ? GRID_STEPS.indexOf(0.25) : index;
  const length = GRID_STEPS.length;
  return GRID_STEPS[((from + (direction >= 0 ? 1 : -1)) % length + length) % length];
}
