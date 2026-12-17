export function clockText(elapsed) {
  const seconds = Math.floor(elapsed);
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
