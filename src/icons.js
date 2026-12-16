const paths = {
  play: '<path fill="#fff" stroke="#28631d" d="M6 4Q6 1 9 3L21 10Q24 12 21 14L9 21Q6 23 6 20Z"/>',
  cup: '<path fill="none" stroke-width="3" d="M7 5H1Q2 14 10 13M17 5H23Q22 14 14 13"/><path fill="#ffdc17" d="M5 2H19Q19 13 14 15V18L19 20V22H5V20L10 18V15Q5 13 5 2Z"/><path stroke="none" d="M8 4H11V10H9Z"/>',
  audio:
    '<path d="M1 8H6L12 3V21L6 16H1Z"/><path fill="none" stroke="white" stroke-width="2.5" d="M16 8Q20 12 16 16M19 4Q26 12 19 20"/>',
  off: '<path d="M1 8H6L12 3V21L6 16H1Z"/><path stroke="white" stroke-width="3" d="M16 9L22 15M16 15L22 9"/>',
  help: '<path d="M4 7C4 -2 21 -2 20 8Q20 11 15 14V16H9V13Q9 11 13 9C18 5 10 4 10 8ZM9 18H15V23H9Z"/>',
  pause: '<path d="M4 3H10V21H4ZM14 3H20V21H14Z"/>',
};
export const icon = (key) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="white" stroke="#683018" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${paths[key]}</svg>`;
