// Layered scenery, drawn in a 1600 × 900 space.
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const grad = (id, ...colors) =>
  '<linearGradient id="' +
  id +
  '" x2="0" y2="1">' +
  colors
    .map((c, i) => '<stop offset="' + i / (colors.length - 1) + '" stop-color="#' + c + '"/>')
    .join('') +
  '</linearGradient>';
const use = (id, x, y, s = 1, r = 0, h = s) =>
  `<use href="#${id}" transform="translate(${x} ${y}) rotate(${r}) scale(${s} ${h})"/>`;
const bush = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})">` +
  repeat(9, (i) => use('blade', 0, 0, 1 + 0.26 * Math.cos(i * 7), i * 21 - 80)) +
  repeat(6, (i) => use('blade', 0, 0, 0.76, i * 32 - 75)) +
  '</g>';
export const island = `<svg id="land" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
<defs>
${grad('sky', '20b9f5', '6de6ff', 'fffcbe')}
${grad('sea', '029ad0', '1fe0da', 'a2ffdb')}
${grad('sand', 'ffe079', 'fff2a0', 'ffbc58')}
${grad('fern', 'bbef23', '45bc29', '007c58')}
${grad('far', '48c8ca', '189dbb')}
${grad('petal', 'ff9954', 'ff3950', 'bf1647')}
<g id="cloud">
<path fill="#c2f6ff" d="M0 0 Q-12 -45 46 -46 C39 -120 161 -162 176 -71 Q232 -87 235 -35 Q315 -38 294 0 Q240 23 0 0"/>
<path fill="#fffef0" d="M0 0 Q-12 -45 46 -46 C39 -120 161 -162 176 -71 Q232 -87 235 -35 Q315 -38 294 0 Q275 -16 223 -11 Q212 -59 172 -40 Q80 -11 0 0"/>
</g>
<g id="rock">
<path fill="url(#far)" d="M0 0 Q37 -37 46 -127 Q48 -189 98 -174 Q121 -170 134 -100 Q147 -36 196 0"/>
<path fill="#98f3d9" opacity=".63" d="M0 0 Q37 -37 46 -127 Q48 -189 98 -174 Q69 -171 67 -125 L62 -48 54 -89 44 -34Z"/>
<path fill="#1bb492" d="M-22 0 Q-19 -31 15 -27 Q42 -66 76 -20 Q111 -60 128 -33 Q178 -63 215 0Z"/>
</g>
<g id="frond" stroke-linejoin="round">
<path fill="url(#fern)" stroke="#076849" stroke-width="5" d="M0 0 Q140 -155 289 28 L210 9 179 -23 193 5 146 1 122 -24 129 0 81 -4 70 -17 71 -4Z"/>
<path fill="#078549" d="M0 0 Q167 -65 289 28 L210 9 179 -23 193 5 146 1 122 -24 129 0 81 -4 70 -17 71 -4Z"/>
</g>
<g id="palm">
<path fill="#af5228" stroke="#713320" stroke-width="9" d="M-194 612 Q-196 304 3 0 L35 5 Q-99 275 -48 609Z"/>
<path fill="#f6973f" d="M-128 560 Q-149 276 17 0 L33 8 Q-103 294 -53 565Z"/>
${repeat(8, (i) => `<path d="M${-31 - i * 36 + i * i * 2} ${66 + i * 62} q${30 + i * 5} 35 ${48 + i * 9} 13" fill="none" stroke="#73351f" stroke-width="8"/>`)}
${use('frond', 0, 0, -1, -20, 1)}${use('frond', 0, 0, 1, -36)}${use('frond', 0, 0, 1, 7)}${use('frond', 0, 0, 0.82, 48)}${use('frond', 0, 0, -0.85, -63, 0.85)}
<g fill="#984220" stroke="#623122" stroke-width="6"><circle r="32"/><circle cx="38" cy="7" r="31"/><circle cx="13" cy="36" r="28"/></g>
</g>
<g id="blade">
<path d="M0 0 Q-100 -84 8 -198 Q100 -80 0 0Z" fill="url(#fern)" stroke="#005e4c" stroke-width="5"/>
<path d="M0 0 L8 -183 Q86 -84 0 0" fill="#02684e" opacity=".46"/>
<path d="M-34 -88 Q-36 -127 -2 -163 Q-27 -112 -34 -88" fill="#edff7e"/>
</g>
<g id="bloom">${repeat(5, (i) => `<path transform="rotate(${i * 72})" d="M0 0 C-74 -40 -21 -78 0 -59 C39 -80 62 -16 0 0" fill="url(#petal)" stroke="#9f2840" stroke-width="4"/>`)}
<circle fill="#ffba1b" r="18"/><circle fill="#fff693" cx="-4" cy="-5" r="10"/></g>
</defs>
<path fill="url(#sky)" d="M0 0H1600V570H0Z"/>
<g fill="white" opacity=".12">${repeat(24, (i) => `<path transform="translate(780 448) rotate(${i * 15})" d="M0 0 L-63 -1100 H63Z"/>`)}</g>
<g class="drift">${use('cloud', 220, 190, 0.85)}${use('cloud', 1080, 165, 0.68)}${use('cloud', 1340, 362, 1.44)}${use('cloud', -120, 397, 1.46)}${use('cloud', 636, 450, 0.83)}</g>
${[
  [-80, 1.8],
  [160, 1.1],
  [474, 0.54],
  [698, 1.14],
  [900, 0.42],
  [1180, 1.38],
  [1380, 2],
]
  .map(([x, s]) => use('rock', x, 546, s))
  .join('')}
<path fill="url(#sea)" d="M0 546H1600V810H0Z"/>
<g class="glint" fill="#fff">${repeat(91, (i) => `<ellipse cx="${(i * 347) % 1600}" cy="${554 + ((i * 71) % 155)}" rx="${7 + (i % 31)}" ry="${1 + (i % 3)}"/>`)}</g>
<path fill="url(#sand)" stroke="#fffeed" stroke-width="14" d="M-50 646 Q187 702 450 674 T980 694 T1660 634 V950H-50Z"/>
${repeat(110, (i) => `<ellipse fill="${i % 2 ? '#ffb352' : '#fffddd'}" cx="${(i * 523) % 1600}" cy="${722 + ((i * 33) % 184)}" rx="${2 + (i % 8)}" ry="${1 + (i % 3)}"/>`)}
${use('palm', 75, 130, 1, 4)}${use('palm', 1525, 295, -0.76, -8, 0.76)}
${bush(0, 785, 1.3)}${bush(1600, 792, 1.31)}${bush(175, 948, 1.11)}${bush(1440, 940, 1.18)}
${use('bloom', 115, 780, 0.89, 20)}${use('bloom', 212, 860, 0.59)}${use('bloom', 1464, 816, 1, -16)}${use('bloom', 1567, 749, 0.56)}
</svg>`;
