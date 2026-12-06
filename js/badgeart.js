// Original 70s-poster park badges, drawn in code (no NPS trademarks used).
import { esc } from './ui.js';

const PAL = {
  dawn:   { s1: '#f7d27a', s2: '#ee9a4a', sun: '#fbf2dc', far: '#c0623a', mid: '#8c3b4a', near: '#3b2416', acc: '#2d6e6a' },
  teal:   { s1: '#a9cfc2', s2: '#efdcae', sun: '#f2c14e', far: '#6f9d93', mid: '#2d6e6a', near: '#2f4a3a', acc: '#d9622b' },
  dusk:   { s1: '#f0b27f', s2: '#b4566a', sun: '#f7d27a', far: '#7a3b55', mid: '#4b2a43', near: '#2b1a24', acc: '#f2c14e' },
  desert: { s1: '#f6dfa8', s2: '#eaa862', sun: '#fbf2dc', far: '#d9622b', mid: '#a8401f', near: '#5a2a14', acc: '#2d6e6a' },
  forest: { s1: '#d6e4c4', s2: '#f1e3c2', sun: '#f2c14e', far: '#7f9f62', mid: '#3f6b4f', near: '#1f3327', acc: '#a8401f' },
  night:  { s1: '#2a3f5f', s2: '#5d6f91', sun: '#f4e7c9', far: '#41557a', mid: '#2a3a57', near: '#141c2b', acc: '#f2c14e' },
  ice:    { s1: '#cfe6ea', s2: '#f4efe0', sun: '#f2c14e', far: '#9cc3cf', mid: '#5f8fa6', near: '#2b4a5e', acc: '#d9622b' },
};
const MOTIF_PAL = {
  mountain: 'teal', canyon: 'desert', desert: 'desert', arch: 'dawn', dunes: 'dawn', coast: 'teal', volcano: 'dusk', glacier: 'ice',
  cave: 'night', swamp: 'forest', lake: 'teal', geyser: 'teal', hoodoo: 'dawn', badlands: 'dawn', cliff: 'desert', cliffdwelling: 'desert',
  falls: 'forest', fort: 'teal', gateway: 'dusk', bristlecone: 'night', springs: 'forest', joshua: 'dusk', saguaro: 'desert', bear: 'forest',
  elk: 'teal', bison: 'dawn', condor: 'dawn', painted: 'dusk', bridge: 'forest', halfdome: 'teal', sequoia: 'forest', redwood: 'forest',
  rainforest: 'forest', smoky: 'dusk', ridge: 'dusk',
};

const ridge = (pts, fill) => `<path d="M0 200 L${pts} L200 200 Z" fill="${fill}"/>`;
const pine = (x, y, h, c) => `<path d="M${x} ${y - h} L${x + h * .32} ${y - h * .45} L${x + h * .18} ${y - h * .45} L${x + h * .38} ${y} L${x - h * .38} ${y} L${x - h * .18} ${y - h * .45} L${x - h * .32} ${y - h * .45} Z" fill="${c}"/>`;
const pines = (xs, y, h, c) => xs.map((x, i) => pine(x, y + (i % 2) * 3, h * (i % 3 === 0 ? 1.15 : .9), c)).join('');
const water = (y, c, c2) => `<rect x="0" y="${y}" width="200" height="${200 - y}" fill="${c}"/>` + [0, 1, 2, 3].map(i => `<path d="M${20 + i * 40} ${y + 8 + (i % 2) * 8} h24" stroke="${c2}" stroke-width="3" stroke-linecap="round"/>`).join('');
const animal = (path, c) => `<path d="${path}" fill="${c}"/>`;

function scene(m, P) {
  switch (m) {
    case 'mountain': return ridge('20 120 50 70 70 95 100 45 130 100 150 80 200 130', P.far) + `<path d="M100 45 L113 70 L106 66 L100 75 L93 66 L87 70 Z" fill="#fbf2dc"/>` + ridge('0 150 40 125 90 150 140 120 200 150', P.mid) + pines([20, 38, 160, 178], 175, 34, P.near) + ridge('0 175 200 172', P.near);
    case 'halfdome': return ridge('0 140 40 120 70 128', P.far) + `<path d="M60 200 L70 120 Q78 62 118 60 L124 60 L124 200 Z" fill="${P.mid}"/><path d="M124 60 L124 200 L130 200 L128 60Z" fill="${P.near}"/>` + ridge('0 165 60 150 130 160 200 140', P.near) + pines([18, 150, 170, 188], 185, 36, P.near);
    case 'canyon': return `<rect x="0" y="80" width="200" height="120" fill="${P.far}"/>` + `<path d="M0 95 L60 95 L70 120 L85 125 L92 160 L108 160 L115 125 L130 120 L140 95 L200 95 L200 200 L0 200Z" fill="${P.mid}"/>` + `<path d="M0 120 L50 120 L60 140 L75 150 L85 200 L0 200Z M200 120 L150 120 L140 140 L125 150 L115 200 L200 200Z" fill="${P.near}"/>` + `<path d="M94 160 Q100 180 106 200 L94 200 Q98 180 94 160Z" fill="${P.acc}"/>`;
    case 'cliff': return `<path d="M0 90 L200 70 L200 200 L0 200Z" fill="${P.far}"/><path d="M0 120 L40 100 Q70 92 120 110 L200 95 L200 200 L0 200Z" fill="${P.mid}"/>` + `<path d="M120 110 Q130 95 145 100 Q150 88 165 96 L170 110Z" fill="#fbf2dc"/>` + ridge('0 165 80 150 200 168', P.near);
    case 'cliffdwelling': return `<path d="M0 60 L200 60 L200 200 L0 200Z" fill="${P.far}"/><path d="M0 95 Q100 70 200 95 L200 135 Q100 120 0 135Z" fill="${P.near}"/>` + [30, 55, 80, 108, 134, 160].map((x, i) => `<rect x="${x}" y="${110 - (i % 2) * 10}" width="22" height="${22 + (i % 2) * 10}" fill="${P.sun}" stroke="${P.near}" stroke-width="2"/><rect x="${x + 8}" y="${120 - (i % 2) * 10}" width="6" height="8" fill="${P.near}"/>`).join('') + ridge('0 170 200 160', P.mid);
    case 'desert': return ridge('0 130 50 110 70 115 100 90 140 115 200 105', P.far) + ridge('0 160 60 145 120 158 200 140', P.mid) + `<path d="M150 175 v-30 q0-8 7-8 q7 0 7 8 v30z M164 160 h10 v-14 q0-6 5-6 q5 0 5 6 v20 h-20z" fill="${P.near}"/>` + ridge('0 180 200 176', P.near);
    case 'saguaro': return ridge('0 140 60 120 120 135 200 115', P.far) + ridge('0 170 200 160', P.mid) + `<path d="M92 190 V90 q0-10 10-10 q10 0 10 10 V190Z M92 140 h-18 V108 q0-8 8-8 q8 0 8 8 v22 h2Z M112 125 h18 V98 q0-8 8-8 q8 0 8 8 v35 h-34Z" fill="${P.near}"/>`;
    case 'joshua': return ridge('0 145 50 120 100 140 160 115 200 135', P.far) + ridge('0 175 200 168', P.mid) + `<path d="M98 190 L102 120 L84 98 L88 94 L103 112 L110 82 L116 84 L110 118 L132 100 L136 104 L108 132 L106 190Z" fill="${P.near}"/>` + [[84, 94], [110, 80], [134, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${P.near}"/>`).join('');
    case 'arch': return `<path d="M0 200 L0 120 Q100 110 200 125 L200 200Z" fill="${P.far}"/><path d="M40 190 L48 95 Q100 40 152 95 L160 190 L136 190 L132 110 Q100 74 68 110 L64 190Z" fill="${P.mid}"/>` + ridge('0 185 200 180', P.near);
    case 'hoodoo': return `<rect x="0" y="120" width="200" height="80" fill="${P.far}"/>` + [20, 45, 70, 95, 120, 145, 170].map((x, i) => `<path d="M${x} 200 V${110 - (i * 37 % 40)} q2-8 10-8 q8 0 10 8 V200Z" fill="${i % 2 ? P.mid : P.far}" stroke="${P.near}" stroke-width="2"/><ellipse cx="${x + 10}" cy="${102 - (i * 37 % 40)}" rx="10" ry="5" fill="${P.near}"/>`).join('') + ridge('0 185 200 180', P.near);
    case 'badlands': return [0, 1, 2, 3].map(i => `<path d="M0 ${200} L0 ${110 + i * 20} L30 ${95 + i * 20} L55 ${115 + i * 20} L85 ${90 + i * 20} L115 ${118 + i * 20} L150 ${92 + i * 20} L175 ${112 + i * 20} L200 ${100 + i * 20} L200 200Z" fill="${[P.far, P.sun, P.mid, P.near][i]}"/>`).join('');
    case 'painted': return [0, 1, 2, 3, 4].map(i => `<path d="M0 200 L0 ${120 + i * 14} Q50 ${100 + i * 14} 100 ${122 + i * 14} T200 ${112 + i * 14} L200 200Z" fill="${[P.far, P.sun, P.mid, P.acc, P.near][i]}"/>`).join('');
    case 'dunes': return `<path d="M0 200 L0 130 Q60 80 120 120 Q160 100 200 115 L200 200Z" fill="${P.far}"/><path d="M0 200 L0 160 Q70 110 140 155 Q170 140 200 150 L200 200Z" fill="${P.mid}"/><path d="M60 128 Q90 110 120 120" stroke="${P.sun}" stroke-width="3" fill="none"/>` + ridge('0 185 200 182', P.near);
    case 'coast': return water(130, P.mid, P.s1) + `<path d="M120 200 L130 90 Q140 70 150 92 L160 130 L200 140 L200 200Z" fill="${P.near}"/>` + pines([136, 150], 98, 26, P.near) + `<path d="M30 118 q6-6 12 0 M50 108 q5-5 10 0" stroke="${P.near}" stroke-width="2.5" fill="none"/>`;
    case 'fort': return water(140, P.mid, P.s1) + `<path d="M40 150 L60 115 L140 115 L160 150Z" fill="${P.far}" stroke="${P.near}" stroke-width="3"/>` + [70, 90, 110, 130].map(x => `<rect x="${x - 6}" y="124" width="8" height="12" rx="4" fill="${P.near}"/>`).join('') + `<path d="M100 115 V80 M100 80 h22 l-6 7 l6 7 h-22" stroke="${P.near}" stroke-width="3" fill="${P.acc}"/>`;
    case 'volcano': return `<path d="M0 200 L60 100 L80 88 L120 88 L140 100 L200 200Z" fill="${P.mid}"/><path d="M80 88 L88 60 Q100 40 112 60 L120 88Z" fill="${P.acc}" opacity=".9"/><path d="M92 60 q8-20 -2-34 M108 58 q10-14 4-30" stroke="${P.s1}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/>` + ridge('0 175 60 160 140 170 200 155', P.near);
    case 'glacier': return ridge('0 110 40 70 80 100 120 55 160 90 200 75', P.far) + `<path d="M40 70 L52 88 L64 82 L80 100 M120 55 L132 75 L142 70 L160 90" stroke="#fff" stroke-width="5" fill="none"/>` + `<path d="M50 200 L80 110 L130 110 L160 200Z" fill="#f4f7f5"/><path d="M90 130 L100 170 M115 125 L122 160" stroke="${P.far}" stroke-width="3"/>` + water(170, P.mid, P.s1);
    case 'lake': return ridge('0 120 50 90 90 110 140 80 200 115', P.far) + water(125, P.mid, P.s1) + `<path d="M40 150 l60 0 l-10 10 l-45 0z" fill="${P.near}"/><path d="M70 150 V125 L90 145Z" fill="${P.sun}"/>` + pines([16, 34, 170, 188], 140, 36, P.near);
    case 'geyser': return ridge('0 150 60 135 140 148 200 130', P.far) + `<path d="M100 150 Q86 120 92 60 Q100 30 108 60 Q114 120 100 150Z" fill="#fbf2dc" opacity=".95"/><circle cx="84" cy="80" r="14" fill="#fbf2dc" opacity=".85"/><circle cx="118" cy="70" r="16" fill="#fbf2dc" opacity=".85"/>` + `<ellipse cx="100" cy="160" rx="50" ry="10" fill="${P.acc}"/>` + pines([20, 40, 160, 182], 190, 40, P.near);
    case 'springs': return ridge('0 120 60 95 120 115 200 100', P.mid) + water(150, P.acc, P.s1) + `<path d="M70 145 q4-14 -2-26 M100 145 q4-14 -2-26 M130 145 q4-14 -2-26" stroke="#fbf2dc" stroke-width="4" fill="none" stroke-linecap="round"/>` + pines([20, 180], 150, 40, P.near);
    case 'cave': return `<rect width="200" height="200" fill="${P.near}"/><path d="M0 0 H200 V40 L180 60 L170 40 L150 75 L140 45 L120 70 L110 40 L95 80 L85 45 L70 65 L55 40 L40 70 L25 45 L10 60 L0 45Z" fill="${P.mid}"/><path d="M0 200 L20 170 L35 185 L60 150 L75 175 L100 140 L120 170 L140 150 L160 180 L180 160 L200 185 V200Z" fill="${P.mid}"/>` + [40, 90, 150].map(x => `<circle cx="${x}" cy="${110 + (x % 3) * 6}" r="2" fill="${P.sun}"/>`).join('') + `<path d="M120 90 q10-8 20 0 q-10-2 -10 8 q0-10 -10-8z" fill="${P.sun}"/>`;
    case 'swamp': return water(140, P.mid, P.s1) + [30, 70, 120, 165].map((x, i) => `<path d="M${x} 150 V${70 + i * 8} M${x - 6} 150 L${x} 140 L${x + 6} 150" stroke="${P.near}" stroke-width="6" fill="none"/><ellipse cx="${x}" cy="${66 + i * 8}" rx="24" ry="12" fill="${P.near}"/>`).join('') + `<path d="M0 66 Q40 40 80 70" stroke="${P.far}" stroke-width="2" fill="none"/>`;
    case 'falls': return `<path d="M0 200 L0 80 L80 70 L80 200Z M120 200 L120 70 L200 80 L200 200Z" fill="${P.mid}"/><rect x="80" y="70" width="40" height="110" fill="#e6f0ea"/><path d="M88 75 V175 M100 75 V178 M112 75 V175" stroke="${P.s1}" stroke-width="3"/>` + water(176, P.acc, P.s1) + pines([20, 45, 160, 182], 82, 34, P.near);
    case 'bridge': return ridge('0 100 100 80 200 100', P.far) + `<path d="M0 200 L0 120 Q100 90 200 120 L200 200Z" fill="${P.mid}"/><path d="M20 110 H180" stroke="${P.near}" stroke-width="6"/><path d="M40 112 Q100 210 160 112" stroke="${P.acc}" stroke-width="7" fill="none"/>` + [55, 75, 100, 125, 145].map(x => `<path d="M${x} 112 V${x === 100 ? 160 : 140}" stroke="${P.acc}" stroke-width="3"/>`).join('') + pines([14, 186], 190, 40, P.near);
    case 'gateway': return `<rect x="0" y="160" width="200" height="40" fill="${P.mid}"/>` + [20, 40, 55, 140, 160, 175].map((x, i) => `<rect x="${x}" y="${130 - (i % 3) * 12}" width="14" height="${40 + (i % 3) * 12}" fill="${P.near}"/>`).join('') + `<path d="M60 172 Q62 40 100 36 Q138 40 140 172 L132 172 Q130 54 100 50 Q70 54 68 172Z" fill="#e8e3d6" stroke="${P.near}" stroke-width="2"/>` + water(176, P.far, P.s1);
    case 'bristlecone': return ridge('0 150 50 110 110 140 160 100 200 130', P.far) + ridge('0 185 200 175', P.mid) + `<path d="M100 185 Q96 150 80 130 Q70 115 52 112 M92 150 Q110 120 132 116 Q146 110 150 96 M100 160 Q104 140 118 136" stroke="${P.near}" stroke-width="7" fill="none" stroke-linecap="round"/>` + `<circle cx="50" cy="110" r="9" fill="${P.acc}"/><circle cx="150" cy="94" r="10" fill="${P.acc}"/>` + [30, 60, 140, 170].map(x => `<circle cx="${x}" cy="${40 + x % 30}" r="1.8" fill="${P.sun}"/>`).join('');
    case 'sequoia': case 'redwood': case 'rainforest': return `<rect x="0" y="150" width="200" height="50" fill="${P.mid}"/>` + [[40, 26], [100, 34], [160, 24]].map(([x, w]) => `<rect x="${x - w / 2}" y="20" width="${w}" height="180" fill="${m === 'rainforest' ? P.near : P.acc}"/><path d="M${x - w / 2 + 6} 30 V200 M${x + w / 2 - 8} 30 V200" stroke="${P.near}" stroke-width="2" opacity=".5"/>`).join('') + pines([70, 130], 170, 50, P.near) + `<path d="M0 0 H200 V30 Q150 50 100 30 Q50 50 0 30Z" fill="${P.far}"/>`;
    case 'smoky': case 'ridge': return [0, 1, 2, 3].map(i => `<path d="M0 200 L0 ${90 + i * 24} Q50 ${70 + i * 24} 100 ${92 + i * 24} Q150 ${66 + i * 24} 200 ${88 + i * 24} L200 200Z" fill="${[P.s2, P.far, P.mid, P.near][i]}" opacity="${[.7, 1, 1, 1][i]}"/>`).join('');
    case 'bear': return water(150, P.mid, P.s1) + ridge('0 120 60 90 120 110 200 95', P.far) + animal('M60 150 Q62 120 90 116 Q120 112 132 126 L146 122 Q154 124 150 132 L140 138 L140 150 L128 150 L126 140 L100 142 L98 150 L86 150 L84 140 Q72 146 72 150Z', P.near) + `<path d="M150 135 l10 -6 l2 6 z" fill="${P.acc}"/>`;
    case 'bison': return ridge('0 140 70 120 140 135 200 125', P.far) + ridge('0 185 200 172', P.mid) + animal('M50 172 Q48 130 80 120 Q100 106 122 122 Q140 120 150 140 L152 158 L142 160 L140 150 L132 152 L130 172 L120 172 L118 156 L86 158 L84 172 L74 172 L72 158 Q60 160 58 172Z', P.near) + `<path d="M148 140 q8 -2 8 -8" stroke="${P.sun}" stroke-width="3" fill="none"/>`;
    case 'elk': return ridge('0 120 50 80 100 105 150 70 200 110', P.far) + ridge('0 175 200 165', P.mid) + animal('M70 170 L72 140 Q76 124 100 124 L124 124 Q132 110 136 100 L142 102 L138 126 L132 136 L132 170 L124 170 L122 144 L84 146 L82 170Z', P.near) + `<path d="M138 102 L130 74 M134 88 L122 80 M132 80 L124 66 M140 100 L150 74 M146 86 L158 78 M148 78 L156 64" stroke="${P.near}" stroke-width="3.5" stroke-linecap="round"/>`;
    case 'condor': return ridge('0 150 30 110 50 130 70 95 90 125 120 90 150 130 200 120', P.mid) + ridge('0 185 200 175', P.near) + `<path d="M40 70 Q80 54 100 66 Q120 54 160 70 Q130 66 112 74 L100 80 L88 74 Q70 66 40 70Z" fill="${P.near}"/>`;
    default: return ridge('20 120 60 80 100 110 140 70 200 120', P.far) + ridge('0 160 200 150', P.mid);
  }
}

function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

export function parkBadge(p, { earned = true, size = 150 } = {}) {
  const P = PAL[MOTIF_PAL[p.motif] || 'teal'];
  const id = 'b' + p.id;
  const sunY = 60 + (hash(p.id) % 20);
  const sunX = 60 + (hash(p.name) % 80);
  const name = p.name.length > 22 ? p.name.replace('of the ', '').replace('National ', '') : p.name;
  const fs = name.length > 14 ? 14 : 16;
  return `<svg viewBox="0 0 240 232" width="${size}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(p.name)} badge${earned ? '' : ' (not yet earned)'}">
  <defs>
    <clipPath id="${id}c"><circle cx="120" cy="118" r="92"/></clipPath>
    <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.s1}"/><stop offset="1" stop-color="${P.s2}"/></linearGradient>
    <path id="${id}t" d="M42 118 A78 78 0 0 1 198 118"/>
  </defs>
  <circle cx="120" cy="118" r="112" fill="#3b2416"/>
  <circle cx="120" cy="118" r="106" fill="${P.sun}" />
  <circle cx="120" cy="118" r="100" fill="#3b2416"/>
  <g clip-path="url(#${id}c)">
    <rect x="20" y="18" width="200" height="200" fill="url(#${id}g)"/>
    ${[0, 1, 2].map(i => `<rect x="20" y="${44 + i * 12}" width="200" height="5" fill="${P.sun}" opacity="${.18 - i * .04}"/>`).join('')}
    ${p.motif === 'cave' ? '' : `<circle cx="${20 + sunX}" cy="${18 + sunY}" r="24" fill="${P.sun}"/>`}
    <g transform="translate(20 18)">${scene(p.motif, P)}</g>
  </g>
  <circle cx="120" cy="118" r="92" fill="none" stroke="#3b2416" stroke-width="4"/>
  <path d="M22 196 L40 186 L200 186 L218 196 L200 206 L208 222 L32 222 L40 206 Z" fill="${P.acc}" stroke="#3b2416" stroke-width="3" stroke-linejoin="round"/>
  <rect x="36" y="184" width="168" height="40" rx="6" fill="#fbf2dc" stroke="#3b2416" stroke-width="3"/>
  <text x="120" y="206" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="800" font-size="${fs}" fill="#3b2416" ${name.length > 14 ? 'textLength="154" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(name.toUpperCase())}</text>
  <text x="120" y="219" text-anchor="middle" font-family="Karla, sans-serif" font-weight="800" font-size="9" letter-spacing="2.5" fill="${P.mid}">${esc(p.state)} · EST. ${p.est}</text>
  </svg>`;
}

// milestone badges
export function milestoneBadge({ label, sub, color = '#d9622b', glyph = '★' }, size = 120) {
  return `<svg viewBox="0 0 200 212" width="${size}" xmlns="http://www.w3.org/2000/svg">
    <path d="M100 8 L184 52 L184 140 L100 206 L16 140 L16 52 Z" fill="#3b2416"/>
    <path d="M100 20 L172 58 L172 134 L100 192 L28 134 L28 58 Z" fill="${color}"/>
    ${[0, 1, 2, 3].map(i => `<path d="M28 ${96 + i * 10} L172 ${96 + i * 10}" stroke="#fbf2dc" stroke-width="4" opacity="${.5 - i * .1}"/>`).join('')}
    <circle cx="100" cy="80" r="34" fill="#fbf2dc" stroke="#3b2416" stroke-width="4"/>
    <text x="100" y="${glyph.length > 2 ? 88 : 94}" text-anchor="middle" font-family="Shrikhand, Georgia, serif" font-size="${glyph.length > 3 ? 18 : glyph.length > 2 ? 22 : 34}" fill="#3b2416">${esc(glyph)}</text>
    <rect x="34" y="136" width="132" height="30" rx="6" fill="#fbf2dc" stroke="#3b2416" stroke-width="3"/>
    <text x="100" y="157" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="800" font-size="${label.length > 14 ? 12 : 15}" fill="#3b2416">${esc(label.toUpperCase())}</text>
  </svg>`;
}
