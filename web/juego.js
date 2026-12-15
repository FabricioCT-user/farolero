// Reglas de Farolero. Es la misma partida que farolero/juego.py: misma semilla, mismos pasos.

export const LADO = 7;
export const FAROLES = 5;
export const ACEITE_INICIAL = 40;
export const ENFRIA_CADA = 15;
export const VIENTO = 0.15;
export const RACHA = 3;
export const MAX_PASOS = 1000;

// arriba, derecha, abajo, izquierda
export const MOVIMIENTOS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function mulberry32(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Farolero {
  constructor(semilla) {
    this.azar = mulberry32(semilla);
    const casillas = Array.from({ length: LADO * LADO }, (_, i) => i);
    this.faroles = [];
    for (let i = 0; i < FAROLES; i++) {
      const j = i + Math.floor(this.azar() * (casillas.length - i));
      [casillas[i], casillas[j]] = [casillas[j], casillas[i]];
      this.faroles.push({ x: casillas[i] % LADO, y: Math.floor(casillas[i] / LADO), aceite: ACEITE_INICIAL });
    }
    this.x = this.y = Math.floor(LADO / 2);
    this.paso = 0;
    this.fin = false;
  }

  get capacidad() {
    return Math.max(ACEITE_INICIAL - Math.floor(this.paso / ENFRIA_CADA), 1);
  }

  /** Avanza un paso. Devuelve qué ha pasado, para poder dibujarlo. */
  avanzar(accion) {
    if (this.fin) return { racha: -1, rellenado: -1 };
    const [dx, dy] = MOVIMIENTOS[accion];
    this.x = Math.min(Math.max(this.x + dx, 0), LADO - 1);
    this.y = Math.min(Math.max(this.y + dy, 0), LADO - 1);
    this.paso++;
    for (const f of this.faroles) f.aceite--;

    let racha = -1;
    if (this.azar() < VIENTO) {
      racha = Math.floor(this.azar() * FAROLES);
      this.faroles[racha].aceite -= RACHA;
    }

    let rellenado = -1;
    const cap = this.capacidad;
    this.faroles.forEach((f, i) => {
      const pisado = f.x === this.x && f.y === this.y;
      if (pisado) rellenado = i;
      f.aceite = Math.max(pisado ? cap : Math.min(f.aceite, cap), 0);
      if (f.aceite === 0) this.fin = true;
    });
    if (this.paso >= MAX_PASOS) this.fin = true;
    return { racha, rellenado };
  }

  /** Los 18 números que ve la red, en el mismo orden que en Python. */
  observar() {
    const v = [];
    const orden = [...this.faroles].sort((a, b) => a.aceite - b.aceite); // sort es estable
    for (const f of orden) {
      v.push((f.x - this.x) / (LADO - 1), (f.y - this.y) / (LADO - 1), f.aceite / ACEITE_INICIAL);
    }
    v.push(this.x / (LADO - 1), this.y / (LADO - 1), this.capacidad / ACEITE_INICIAL);
    return v;
  }
}
