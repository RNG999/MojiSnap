const MIN_LINE_THICKNESS_PX = 6;

export function isVisibleBoxSize(width: number, height: number): boolean {
  return Math.min(width, height) >= MIN_LINE_THICKNESS_PX;
}
