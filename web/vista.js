// Dibuja la plaza: el suelo iluminado (luz.js) y, encima, faroles, farolero y partículas.

import { ACEITE_INICIAL, LADO } from './juego.js';
import { Suelo } from './luz.js';

const MARGEN = 0.056;
const CRITICO = 6;
const consultaMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');

export function movimientoReducido() {
  return consultaMovimiento.matches;
}

const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mezclar = (a, b, t) => a + (b - a) * t;
const rgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(mezclar(v, b[i], t))).join(' ')})`;

export class VistaPlaza {
  constructor(canvas, { esHumano = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.esHumano = esHumano;
    this.suelo = Suelo.crear();
    this.tam = 0;
    this.dpr = 1;
    this.partida = null;
    this.valores = null;
    this.particulas = [];
    this.ultimo = 0;
    this.detalle = 1.75;
    this.lentos = 0;
    this.ajustarTamano();
  }

  ajustarTamano() {
    const ancho = this.canvas.parentElement?.clientWidth || this.canvas.clientWidth;
    if (!ancho) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const tam = Math.max(120, Math.floor(ancho));
    if (tam === this.tam && dpr === this.dpr) return;
    this.tam = tam;
    this.dpr = dpr;
    this.canvas.width = this.canvas.height = Math.round(tam * dpr);
  }

  mostrarValores(valores) {
    this.valores = valores;
  }

  reiniciar(partida) {
    this.partida = partida;
    this.x = this.desdeX = partida.x;
    this.y = this.desdeY = partida.y;
    this.mira = 1;
    this.inicioPaso = -1e9;
    this.duracion = 0;
    this.zancada = 0;
    this.racha = { i: -1, t: -1e9 };
    this.relleno = { i: -1, t: -1e9 };
    this.apagado = { i: -1, t: -1e9 };
    this.particulas = [];
    this.brillo = partida.faroles.map((f) => f.aceite / ACEITE_INICIAL);
    this.oscuridad = partida.fin ? 1 : 0;
  }

  registrarPaso(partida, info = {}, duracionMs = 135, ahora = performance.now()) {
    this._mover(ahora);
    this.partida = partida;
    this.desdeX = this.x;
    this.desdeY = this.y;
    if (Math.abs(partida.x - this.x) > 0.01) this.mira = Math.sign(partida.x - this.x);
    this.duracion = movimientoReducido() ? 0 : duracionMs;
    this.inicioPaso = ahora;
    this.zancada++;

    if (info.racha >= 0) {
      this.racha = { i: info.racha, t: ahora };
      this._hojas(partida.faroles[info.racha]);
    }
    if (info.rellenado >= 0) {
      this.relleno = { i: info.rellenado, t: ahora };
      this._chispas(partida.faroles[info.rellenado]);
    }
    if (partida.fin && this.apagado.i < 0) {
      const i = partida.faroles.findIndex((f) => f.aceite <= 0);
      if (i >= 0) {
        this.apagado = { i, t: ahora };
        this._humo(partida.faroles[i]);
      }
    }
  }

  /** La plaza respira siempre (llamas, niebla), salvo si se pide menos movimiento. */
  tieneAnimacionActiva() {
    return Boolean(this.partida) && !movimientoReducido();
  }

  _mover(ahora) {
    const t = this.duracion > 0 ? limitar((ahora - this.inicioPaso) / this.duracion) : 1;
    const s = 1 - (1 - t) ** 2;
    this.x = mezclar(this.desdeX, this.partida.x, s);
    this.y = mezclar(this.desdeY, this.partida.y, s);
    return t;
  }

  /** Si el equipo no llega a unos 35 fotogramas por segundo, el suelo baja de resolución. */
  _vigilarRitmo(dt) {
    this.lentos = dt > 0.028 && dt < 0.05 ? this.lentos + 1 : Math.max(0, this.lentos - 1);
    if (this.lentos > 45 && this.detalle > 0.6) {
      this.detalle = Math.min(this.detalle, this.dpr) * 0.75;
      this.lentos = 0;
    }
  }

  _particula(p) {
    if (!movimientoReducido() && this.particulas.length < 140) this.particulas.push({ t: 0, giro: 0, ...p });
  }

  _chispas(f) {
    for (let k = 0; k < 14; k++) {
      this._particula({
        tipo: 'chispa', x: f.x + 0.5, y: f.y, vx: (Math.random() - 0.5) * 1.5, vy: -0.4 - Math.random() * 1.3,
        g: 1.1, vida: 0.5 + Math.random() * 0.5, r: 0.013 + Math.random() * 0.014,
      });
    }
  }

  _hojas(f) {
    for (let k = 0; k < 8; k++) {
      this._particula({
        tipo: 'hoja', x: f.x - 0.9 - Math.random() * 0.8, y: f.y + Math.random() * 0.9, vx: 2.6 + Math.random() * 1.6,
        vy: (Math.random() - 0.5) * 0.7, g: 0.25, vida: 0.7 + Math.random() * 0.5, r: 0.035 + Math.random() * 0.02,
        giro: Math.random() * 6,
      });
    }
  }

  _humo(f) {
    for (let k = 0; k < 12; k++) {
      this._particula({
        tipo: 'humo', x: f.x + 0.5, y: f.y + 0.02, vx: (Math.random() - 0.5) * 0.18, vy: -0.22 - Math.random() * 0.3,
        g: 0, vida: 1.4 + Math.random() * 1.4, r: 0.06 + Math.random() * 0.06, t: -k * 0.09,
      });
    }
  }

  dibujar(ahora = performance.now()) {
    if (!this.partida) return;
    this.ajustarTamano();
    if (!this.tam) return;

    const { ctx, partida, tam } = this;
    const quieto = movimientoReducido();
    const dt = limitar((ahora - this.ultimo) / 1000, 0, 0.05);
    this._vigilarRitmo(dt);
    this.ultimo = ahora;
    const t = quieto ? 0 : ahora / 1000;
    this._mover(ahora);

    const suave = quieto ? 1 : 1 - Math.exp(-dt * 9);
    this.oscuridad += ((partida.fin ? 1 : 0) - this.oscuridad) * (quieto ? 1 : 1 - Math.exp(-dt * 1.8));
    const luces = partida.faroles.map((f, i) => {
      this.brillo[i] += (f.aceite / ACEITE_INICIAL - this.brillo[i]) * suave;
      if (f.aceite <= 0) return 0;
      const viento = limitar(1 - (ahora - this.racha.t) / 700) * (this.racha.i === i);
      const temblor = quieto ? 1 : 1 + 0.035 * Math.sin(t * 7.3 + i * 2.1) + 0.025 * Math.sin(t * 13.7 + i * 4.7)
        + viento * 0.3 * Math.sin(t * 41) - (f.aceite <= CRITICO ? 0.16 * Math.max(0, Math.sin(t * 9 + i)) : 0);
      const fogonazo = quieto || this.relleno.i !== i ? 0 : 0.35 * limitar(1 - (ahora - this.relleno.t) / 380);
      return (0.16 + 0.84 * this.brillo[i] ** 0.8 + fogonazo) * temblor * (1 - 0.6 * this.oscuridad);
    });

    const celda = (tam * (1 - 2 * MARGEN)) / LADO;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._pintarSuelo(luces, celda, t, ahora, quieto);

    // Desde aquí, una unidad es una casilla.
    ctx.setTransform(this.dpr * celda, 0, 0, this.dpr * celda, this.dpr * tam * MARGEN, this.dpr * tam * MARGEN);
    if (this.valores) this._pintarValores();
    partida.faroles.forEach((f, i) => this._pintarAnillo(f, i, ahora, quieto));

    const piezas = partida.faroles.map((f, i) => ({ y: f.y, pintar: () => this._pintarFarol(f, i, luces[i], t, ahora, quieto) }));
    piezas.push({ y: this.y + 0.01, pintar: () => this._pintarFarolero(luces, ahora, quieto) });
    piezas.sort((a, b) => a.y - b.y).forEach((p) => p.pintar());

    this._pintarParticulas(dt);
    partida.faroles.forEach((f) => this._pintarNumero(f, celda));
  }

  _pintarSuelo(luces, celda, t, ahora, quieto) {
    const { ctx, tam, partida } = this;
    if (this.suelo && !this.suelo.perdido) {
      const datos = partida.faroles.flatMap((f, i) => [f.x + 0.5, f.y + 0.5, luces[i], limitar((f.aceite - 3) / 14)]);
      const a = partida.faroles[this.apagado.i];
      const fuerza = a && !quieto ? limitar(1 - (ahora - this.apagado.t) / 550) ** 2 : 0;
      this.suelo.ajustar(Math.round(tam * Math.min(this.dpr, this.detalle)), MARGEN);
      const imagen = this.suelo.iluminar({
        faroles: datos,
        farolero: [this.x + 0.5, this.y + 0.5, 0.9 - 0.5 * this.oscuridad, 1],
        destello: a ? [a.x + 0.5, a.y + 0.5, fuerza] : [0, 0, 0],
        tiempo: t % 3600,
      });
      ctx.drawImage(imagen, 0, 0, tam, tam);
      return;
    }
    const m = tam * MARGEN;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, tam, tam);
    for (let i = 0; i < LADO * LADO; i++) {
      ctx.fillStyle = i % 2 ? '#141d30' : '#111929';
      ctx.fillRect(m + (i % LADO) * celda + 1, m + Math.floor(i / LADO) * celda + 1, celda - 2, celda - 2);
    }
    ctx.globalCompositeOperation = 'lighter';
    partida.faroles.forEach((f, i) => {
      const cx = m + (f.x + 0.5) * celda;
      const cy = m + (f.y + 0.6) * celda;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, celda * (0.6 + 2 * luces[i]));
      g.addColorStop(0, `rgb(255 180 90 / ${limitar(luces[i] * 0.5)})`);
      g.addColorStop(1, 'rgb(255 140 50 / 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, tam, tam);
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  _pintarValores() {
    const { ctx } = this;
    this.valores.forEach((v, i) => {
      const x = i % LADO;
      const y = Math.floor(i / LADO);
      ctx.fillStyle = `rgb(${Math.round(mezclar(40, 120, v))} ${Math.round(mezclar(90, 235, v))} ${Math.round(mezclar(150, 215, v))} / ${0.06 + 0.5 * v * v})`;
      ctx.beginPath();
      ctx.roundRect(x + 0.05, y + 0.05, 0.9, 0.9, 0.08);
      ctx.fill();
    });
  }

  /** El aceite que queda, como un anillo de luz en el suelo alrededor del farol. */
  _pintarAnillo(f, i, ahora, quieto) {
    const { ctx } = this;
    const cx = f.x + 0.5;
    const cy = f.y + 0.76;
    const lleno = limitar(f.aceite / ACEITE_INICIAL);
    ctx.lineWidth = 0.055;
    ctx.strokeStyle = 'rgb(5 8 15 / 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 0.36, 0.17, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (lleno > 0) {
      ctx.strokeStyle = f.aceite <= CRITICO ? '#ff5a3c' : f.aceite <= 13 ? '#ff9a3d' : '#ffd08a';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 0.36, 0.17, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lleno);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
    const p = (ahora - this.relleno.t) / 600;
    if (this.relleno.i === i && p < 1 && !quieto) {
      ctx.strokeStyle = `rgb(255 220 150 / ${(1 - p) * 0.8})`;
      ctx.lineWidth = 0.03;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 0.36 + p * 0.7, 0.17 + p * 0.33, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  _pintarFarol(f, i, luz, t, ahora, quieto) {
    const { ctx } = this;
    const vivo = f.aceite > 0;
    ctx.save();
    ctx.translate(f.x + 0.5, f.y + 0.76);
    ctx.scale(1.12, 1.12);

    const hierro = ctx.createLinearGradient(-0.06, 0, 0.06, 0);
    hierro.addColorStop(0, '#0b101b');
    hierro.addColorStop(0.45, vivo ? '#4b4038' : '#2c3546');
    hierro.addColorStop(1, '#090d16');
    ctx.fillStyle = hierro;
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.12, 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.07, 0);
    ctx.lineTo(-0.03, -0.1);
    ctx.lineTo(-0.022, -0.5);
    ctx.lineTo(0.022, -0.5);
    ctx.lineTo(0.03, -0.1);
    ctx.lineTo(0.07, 0);
    ctx.fill();
    ctx.fillRect(-0.09, -0.515, 0.18, 0.028);

    // Cristal: más ancho por arriba, como los fernandinos
    const cristal = new Path2D('M-.085-.51L-.145-.83L.145-.83L.085-.51Z');
    if (vivo) {
      const g = ctx.createRadialGradient(0, -0.65, 0.01, 0, -0.66, 0.2);
      const a = limitar(0.25 + luz * 0.7);
      g.addColorStop(0, `rgb(255 226 150 / ${a})`);
      g.addColorStop(1, `rgb(214 112 34 / ${a * 0.6})`);
      ctx.fillStyle = '#1a1410';
      ctx.fill(cristal);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = '#141b29';
    }
    ctx.fill(cristal);

    if (vivo) {
      const viento = limitar(1 - (ahora - this.racha.t) / 700) * (this.racha.i === i);
      const alto = 0.09 + 0.13 * this.brillo[i];
      const ancho = 0.03 + 0.022 * this.brillo[i];
      const vaiven = quieto ? 0 : Math.sin(t * 8 + i * 2) * 0.008 + viento * (0.07 + 0.03 * Math.sin(t * 45));
      const llama = (escala, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -0.54);
        ctx.bezierCurveTo(-ancho * 1.5 * escala, -0.56, -ancho * escala, -0.54 - alto * 0.6 * escala, vaiven * escala, -0.54 - alto * escala);
        ctx.bezierCurveTo(ancho * escala, -0.54 - alto * 0.6 * escala, ancho * 1.5 * escala, -0.56, 0, -0.54);
        ctx.fill();
      };
      llama(1, f.aceite <= CRITICO ? '#ff7a3a' : '#ffb84a');
      llama(0.6, '#fff4cf');
    }

    ctx.strokeStyle = vivo ? '#2b221b' : '#313c50';
    ctx.lineWidth = 0.018;
    ctx.stroke(cristal);
    ctx.fillStyle = vivo ? '#1d1815' : '#1b2334';
    ctx.beginPath();
    ctx.moveTo(-0.17, -0.825);
    ctx.quadraticCurveTo(-0.05, -0.87, -0.035, -0.94);
    ctx.lineTo(0.035, -0.94);
    ctx.quadraticCurveTo(0.05, -0.87, 0.17, -0.825);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-0.012, -0.98, 0.024, 0.05);

    if (vivo) {
      const r = 0.32 + 0.5 * luz;
      const g = ctx.createRadialGradient(0, -0.66, 0, 0, -0.66, r);
      g.addColorStop(0, `rgb(255 190 100 / ${limitar(0.5 * luz)})`);
      g.addColorStop(0.3, `rgb(255 150 60 / ${limitar(0.16 * luz)})`);
      g.addColorStop(1, 'rgb(255 130 40 / 0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(-r, -0.66 - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  _pintarNumero(f, celda) {
    const { ctx } = this;
    const px = Math.max(10.5 / celda, 0.2);
    ctx.font = `700 ${px}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = px * 0.36;
    ctx.strokeStyle = 'rgb(5 8 15 / 0.85)';
    ctx.strokeText(f.aceite, f.x + 0.82, f.y + 0.84);
    ctx.fillStyle = f.aceite <= 0 ? '#9fb0cc' : f.aceite <= CRITICO ? '#ffb3a0' : '#fff3dc';
    ctx.fillText(f.aceite, f.x + 0.82, f.y + 0.84);
  }

  _pintarFarolero(luces, ahora, quieto) {
    const { ctx, partida } = this;
    // Luz que recibe y de qué lado le llega, para que la capa se encienda por ahí.
    let total = 0;
    let lado = 0;
    partida.faroles.forEach((f, i) => {
      const dx = f.x - this.x;
      const dy = f.y - this.y;
      const l = luces[i] / (1 + 0.8 * (dx * dx + dy * dy));
      total += l;
      lado += l * limitar(dx, -1, 1);
    });
    const luz = limitar(total * 0.9);
    const haciaLuz = total > 0 ? limitar(lado / total, -1, 1) * this.mira : 0;

    const t = this.duracion > 0 ? limitar((ahora - this.inicioPaso) / this.duracion) : 1;
    const andar = quieto ? 0 : Math.sin(t * Math.PI);
    const pie = andar * (this.zancada % 2 ? 1 : -1);
    const rellenando = quieto ? 0 : limitar(1 - (ahora - this.relleno.t) / 420);
    const enFarol = partida.faroles.some((f) => f.x === partida.x && f.y === partida.y);

    ctx.save();
    ctx.translate(this.x + (enFarol ? 0.22 : 0.5), this.y + 0.86 - andar * 0.035);
    const mira = enFarol ? 1 : this.mira;
    ctx.scale(mira * 1.34, 1.34);

    ctx.strokeStyle = '#0a0e18';
    ctx.lineWidth = 0.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.045, -0.1);
    ctx.lineTo(-0.05 - pie * 0.06, 0);
    ctx.moveTo(0.045, -0.1);
    ctx.lineTo(0.05 + pie * 0.06, 0);
    ctx.stroke();

    const sombra = [24, 33, 54];
    const claro = this.esHumano ? [150, 178, 222] : [222, 150, 78];
    const capa = ctx.createLinearGradient(-0.17, 0, 0.17, 0);
    capa.addColorStop(0, rgb(sombra, claro, 0.12 + luz * (0.4 - 0.4 * haciaLuz)));
    capa.addColorStop(0.5, rgb(sombra, claro, 0.06 + luz * 0.2));
    capa.addColorStop(1, rgb(sombra, claro, 0.12 + luz * (0.4 + 0.4 * haciaLuz)));
    const vuelo = andar * 0.06;
    ctx.fillStyle = capa;
    ctx.strokeStyle = 'rgb(5 8 15 / 0.75)';
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    ctx.moveTo(-0.05, -0.43);
    ctx.bezierCurveTo(-0.14, -0.34, -0.15 - vuelo, -0.18, -0.17 - vuelo, -0.06);
    ctx.quadraticCurveTo(0, -0.02, 0.13 - vuelo * 0.4, -0.06);
    ctx.bezierCurveTo(0.13, -0.2, 0.12, -0.36, 0.05, -0.43);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pértiga: se levanta hacia la llama al rellenar
    ctx.save();
    ctx.translate(0.09, -0.26);
    ctx.rotate(0.22 + rellenando * 0.28);
    ctx.strokeStyle = rgb([70, 62, 58], [214, 170, 110], luz);
    ctx.lineWidth = 0.026;
    ctx.beginPath();
    ctx.moveTo(0, 0.17);
    ctx.lineTo(0, -0.42);
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, -0.46, 0, 0, -0.46, 0.17);
    g.addColorStop(0, 'rgb(255 214 140 / 0.95)');
    g.addColorStop(0.25, 'rgb(255 170 80 / 0.5)');
    g.addColorStop(1, 'rgb(255 150 60 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-0.17, -0.63, 0.34, 0.34);
    ctx.restore();

    ctx.fillStyle = rgb([104, 88, 84], [244, 200, 156], 0.25 + luz * 0.75);
    ctx.beginPath();
    ctx.arc(0.01, -0.475, 0.068, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = this.esHumano ? '#8fb4ea' : '#d9843b';
    ctx.beginPath();
    ctx.ellipse(0, -0.41, 0.075, 0.03, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgb([18, 24, 40], [104, 82, 66], luz * 0.7);
    ctx.beginPath();
    ctx.ellipse(0, -0.525, 0.15, 0.036, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-0.078, -0.67, 0.156, 0.15, [0.03, 0.03, 0, 0]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = this.esHumano ? '#8fb4ea' : '#d9843b';
    ctx.fillRect(-0.077, -0.563, 0.154, 0.026);
    ctx.restore();
  }

  _pintarParticulas(dt) {
    const { ctx } = this;
    this.particulas = this.particulas.filter((p) => {
      p.t += dt;
      if (p.t < 0) return true;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const resta = 1 - p.t / p.vida;
      if (resta <= 0) return false;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.tipo === 'hoja') {
        ctx.rotate(p.giro + p.t * 7);
        ctx.fillStyle = `rgb(176 128 78 / ${Math.min(1, resta * 2) * 0.85})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.45, 0, 0, Math.PI * 2);
      } else if (p.tipo === 'humo') {
        ctx.fillStyle = `rgb(150 165 195 / ${resta * 0.17})`;
        ctx.beginPath();
        ctx.arc(Math.sin(p.t * 3 + p.r * 90) * 0.04, 0, p.r * (1 + p.t * 1.5), 0, Math.PI * 2);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgb(255 ${Math.round(130 + 90 * resta)} 70 / ${resta})`;
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
      return true;
    });
  }
}
