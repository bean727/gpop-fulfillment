export function keyboardVisible(
  layoutHeight: number,
  visibleHeight: number,
  editing: boolean,
  scale = 1,
) {
  return (
    editing && Math.abs(scale - 1) < 0.05 && layoutHeight - visibleHeight > 140
  );
}
