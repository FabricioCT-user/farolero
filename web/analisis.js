import { Farolero, LADO } from './juego.js';
import { valores } from './red.js';

export function mapaDeValor(capas, partida) {
  const valoresCasillas = new Float64Array(LADO * LADO);
  const orden = [...partida.faroles].sort((a, b) => a.aceite - b.aceite);
  const entrada = new Array(18);
  for (let i = 0; i < orden.length; i++) entrada[i * 3 + 2] = orden[i].aceite / 40;
  const capacidad = Math.max(40 - Math.floor(partida.paso / 15), 1) / 40;
  const maxSalidas = Math.max(...capas.map((capa) => capa.salidas));
  const bufferA = new Array(maxSalidas);
  const bufferB = new Array(maxSalidas);
  for (let indice = 0; indice < valoresCasillas.length; indice++) {
    const x = indice % LADO;
    const y = Math.floor(indice / LADO);
    for (let i = 0; i < orden.length; i++) {
      entrada[i * 3] = (orden[i].x - x) / 6;
      entrada[i * 3 + 1] = (orden[i].y - y) / 6;
    }
    entrada[15] = x / 6;
    entrada[16] = y / 6;
    entrada[17] = capacidad;
    let actual = entrada;
    for (let n = 0; n < capas.length; n++) {
      const capa = capas[n];
      const salida = n % 2 === 0 ? bufferA : bufferB;
      for (let j = 0; j < capa.salidas; j++) {
        let suma = capa.sesgos[j];
        for (let i = 0; i < capa.entradas; i++) suma += actual[i] * capa.pesos[i * capa.salidas + j];
        salida[j] = n < capas.length - 1 ? Math.max(suma, 0) : suma;
      }
      actual = salida;
    }
    const q = actual;
    let mejor = q[0];
    for (let i = 1; i < capas.at(-1).salidas; i++) if (q[i] > mejor) mejor = q[i];
    valoresCasillas[indice] = mejor;
  }
  let minimo = Infinity;
  let maximo = -Infinity;
  for (const v of valoresCasillas) { minimo = Math.min(minimo, v); maximo = Math.max(maximo, v); }
  const rango = maximo - minimo;
  for (let i = 0; i < valoresCasillas.length; i++) valoresCasillas[i] = rango === 0 ? 0.5 : (valoresCasillas[i] - minimo) / rango;
  return valoresCasillas;
}

export function analizar(capas, semilla, acciones) {
  const partida = new Farolero(semilla);
  const pasos = [];
  const aceites = [];
  const candidatos = [];
  for (const accion of acciones) {
    if (partida.fin) break;
    const q = valores(capas, partida.observar());
    let mejor = 0;
    for (let i = 1; i < q.length; i++) if (q[i] > q[mejor]) mejor = i;
    pasos.push(accion);
    partida.avanzar(accion);
    aceites.push(partida.faroles.map((f) => f.aceite));
    const coste = q[mejor] - q[accion];
    if (coste > 0) candidatos.push({ paso: partida.paso, elegida: accion, mejor, coste });
  }
  candidatos.sort((a, b) => b.coste - a.coste || a.paso - b.paso);
  return { pasos, apagado: partida.faroles.findIndex((f) => f.aceite === 0), aceites, momentos: candidatos.slice(0, 3) };
}

export function semillaDelDia(fecha = new Date()) {
  const dia = fecha.getFullYear() * 10000 + (fecha.getMonth() + 1) * 100 + fecha.getDate();
  let x = dia >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

function ordinalLocal(fecha) {
  return Math.floor(Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()) / 86400000);
}

export function numeroDeNoche(fecha = new Date()) {
  const referencia = new Date(2026, 11, 15);
  return ordinalLocal(fecha) - ordinalLocal(referencia) + 1;
}

export function textoCompartir({ numero, semilla, pasos, pasosRed, url }) {
  return `Noche ${numero}: aguanté ${pasos} pasos (la red, ${pasosRed}). Semilla ${semilla}. ${url}`;
}
