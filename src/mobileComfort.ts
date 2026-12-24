export const phoneLayoutQuery =
  "(max-width:760px), (max-width:1000px) and (max-height:500px) and (pointer:coarse)";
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
