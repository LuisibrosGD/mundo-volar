/** Dibujo del teclado y el mouse, con las teclas que usa el juego encendidas. */
const U = 62, GAP = 6;
/** Tecla: letra, ancho en teclas y, si se usa, lo que hace. Una | parte el renglón. */
type Key = [label: string, width?: number, does?: string];
const plain = (keys: string): Key[] => keys.split(' ').map((k) => [k]);

const ROWS: Key[][] = [
  [['Esc', 1, 'pausa'], ['', -0.5], ...plain('F1 F2 F3 F4'), ['', -0.25], ...plain('F5 F6 F7 F8'), ['', -0.25], ...plain('F9 F10 F11 F12'), ['', 1]],
  [['|'], ['1', 1, 'Eclipse'], ['2', 1, 'Espectro'], ['3', 1, 'Obsidiana'], ...plain("4 5 6 7 8 9 0 ' ¿"), ['←', 2]],
  [['Tab', 1.5], ['Q', 1, 'bajar'], ['W', 1, 'avanzar'], ['E', 1, 'poderes'], ['R', 1, 'reiniciar'], ...plain('T Y U I O P ´ +'), ['', 1.5]],
  [['Bloq', 1.75], ['A', 1, 'izquierda'], ['S', 1, 'frenar'], ['D', 1, 'derecha'], ...plain('F G H J K L Ñ {'), ['Enter', 2.25]],
  [['Shift', 2.25, 'correr y acelerar'], ['Z'], ['X'], ['C', 1, 'caer'], ...plain('V B N M , . -'), ['Shift', 2.75, 'correr y acelerar']],
  [['Ctrl', 1.25], ['Win', 1.25], ['Alt', 1.25], ['Espacio', 6.25, 'un toque: saltar · mantener y soltar: salto alto|dos toques: volar · volando: subir'], ['Alt Gr', 1.25], ['Fn', 1.25], ['Menú', 1.25], ['Ctrl', 1.25]],
];

function key(x: number, y: number, [label, width = 1, does]: Key): string {
  const w = width * U - GAP, h = U - GAP, mid = x + w / 2;
  const box = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>`;
  if (!does) return `<g class="off">${box}<text x="${mid}" y="${y + h / 2 + 5}">${label}</text></g>`;
  const lines = does.split('|'), top = lines.length > 1 ? 19 : 27;
  return `<g class="on">${box}<text class="name" x="${mid}" y="${y + top}">${label}</text>${lines.map((l, i) => `<text x="${mid}" y="${y + top + (lines.length > 1 ? 16 : 18) + i * 14}">${l}</text>`).join('')}</g>`;
}

export function drawControls(): string {
  let keys = '';
  ROWS.forEach((row, r) => {
    let x = 0;
    for (const k of row) {
      const w = k[1] ?? 1;
      if (w > 0) keys += key(x, r * U + (r ? 10 : 0), k);
      x += Math.abs(w) * U;
    }
  });
  const m = 1068;
  return `<svg viewBox="-2 -2 1184 410" aria-hidden="true">${keys}
    <g class="mouse">
      <rect class="body" x="${m - 58}" y="34" width="116" height="188" rx="56"/>
      <path class="click" d="M${m - 5} 34 h-1 a52 56 0 0 0 -52 56 v22 h53 z"/>
      <path class="click" d="M${m + 5} 34 h1 a52 56 0 0 1 52 56 v22 h-53 z"/>
      <rect class="wheel" x="${m - 6}" y="60" width="12" height="32" rx="6"/>
      <path class="move" d="M${m - 74} 118 l-14 12 l14 12 M${m + 74} 118 l14 12 l-14 12 M${m - 12} 22 l12 -14 l12 14 M${m - 12} 234 l12 14 l12 -14"/>
      <text class="name hot" x="${m}" y="278">Clic izquierdo</text><text x="${m}" y="296">usar el poder</text><text x="${m}" y="313">elegido con E</text>
      <text class="name hot" x="${m}" y="340">Clic derecho</text><text x="${m}" y="358">ver sin cambiar el rumbo</text>
      <text class="name" x="${m}" y="385">Mover</text><text x="${m}" y="403">mirar y dirigir</text>
    </g></svg>`;
}
