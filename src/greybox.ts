// Greybox mode: the default look while the MVP is being tested.
// Every cube and item is a plain grey primitive with its name written on it,
// so tests are about the interaction, not the art. The art is still in the
// code: add ?art to the URL to see it.

export const GREYBOX = !new URLSearchParams(location.search).has('art');

/** shared greys: light (top), mid (left side), dark (right side), edge lines */
export const GREY = {
  top: '#d4d4d4',
  left: '#ababab',
  right: '#8e8e8e',
  edge: '#5a5a5a',
  label: '#333333',
};

const S = `stroke="${GREY.edge}" stroke-width="3" stroke-linejoin="round"`;

/** Greybox palette icons: one plain shape per item. */
export const GREY_SVG: Record<string, string> = {
  raise: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path d="M20 53 L50 68 L50 102 L20 87 Z" fill="${GREY.left}"/><path d="M50 68 L80 53 L80 87 L50 102 Z" fill="${GREY.right}"/>
  <path d="M50 38 L80 53 L50 68 L20 53 Z" fill="${GREY.top}"/>
  <path d="M50 38 L80 53 L80 87 L50 102 L20 87 L20 53 Z" fill="none" ${S}/>
  <path d="M50 4 L66 22 L56 22 L56 34 L44 34 L44 22 L34 22 Z" fill="#fff" ${S}/>
</svg>`,
  lower: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path d="M20 67 L50 82 L50 96 L20 81 Z" fill="${GREY.left}"/><path d="M50 82 L80 67 L80 81 L50 96 Z" fill="${GREY.right}"/>
  <path d="M50 52 L80 67 L50 82 L20 67 Z" fill="${GREY.top}"/>
  <path d="M50 52 L80 67 L80 81 L50 96 L20 81 L20 67 Z" fill="none" ${S}/>
  <path d="M50 46 L66 28 L56 28 L56 6 L44 6 L44 28 L34 28 Z" fill="#fff" ${S}/>
</svg>`,
  stairs: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path d="M10 92 L10 70 L30 70 L30 50 L50 50 L50 30 L70 30 L70 10 L90 10 L90 92 Z" fill="${GREY.left}" ${S}/>
</svg>`,
  // sphere on a cylinder
  tree: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 130">
  <rect x="42" y="74" width="16" height="50" rx="3" fill="${GREY.right}" ${S}/>
  <circle cx="50" cy="46" r="38" fill="${GREY.top}" ${S}/>
</svg>`,
  // cone
  pine: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150">
  <rect x="43" y="116" width="14" height="28" rx="3" fill="${GREY.right}" ${S}/>
  <path d="M50 6 L86 120 L14 120 Z" fill="${GREY.top}" ${S}/>
</svg>`,
  // dome on a stem
  mushroom: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect x="36" y="50" width="28" height="44" rx="6" fill="${GREY.right}" ${S}/>
  <path d="M8 56 A42 42 0 0 1 92 56 Z" fill="${GREY.top}" ${S}/>
</svg>`,
  // three dots on stems
  flowers: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path d="M28 92 L28 50 M50 92 L50 30 M72 92 L72 54" stroke="${GREY.edge}" stroke-width="4" stroke-linecap="round"/>
  <circle cx="28" cy="44" r="13" fill="${GREY.top}" ${S}/>
  <circle cx="50" cy="24" r="13" fill="${GREY.top}" ${S}/>
  <circle cx="72" cy="48" r="13" fill="${GREY.top}" ${S}/>
</svg>`,
  // wide capsule
  bush: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 76">
  <rect x="6" y="18" width="88" height="52" rx="26" fill="${GREY.top}" ${S}/>
</svg>`,
  // low hexagon
  rock: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 70">
  <path d="M8 62 L18 26 L42 12 L70 16 L90 34 L94 62 Z" fill="${GREY.left}" ${S}/>
</svg>`,
};
