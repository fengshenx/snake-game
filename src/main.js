import './style.css';
import { icon } from './icons.js';
import './start.js';
document
  .querySelectorAll('[data-icon]')
  .forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
const motes = document.createElement('div');
motes.id = 'motes';
for (let i = 0; i < 36; i++) {
  const p = document.createElement('i');
  p.style.cssText = `left:${(i * 47) % 100}%;top:${(i * 31) % 100}%;animation-delay:-${i * 0.7}s;animation-duration:${5 + (i % 5)}s`;
  motes.append(p);
}
document.getElementById('game').prepend(motes);
