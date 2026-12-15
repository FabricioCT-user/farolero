// Los rivales, de menos a más fuertes. «aprendiz» y «maestro» son las mismas
// estrategias que mas_bajo y planificador en farolero/rivales.py.

import { Farolero, mulberry32 } from './juego.js';

const DESPISTE = 0.3;

const distancia = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Un paso hacia el objetivo, primero en horizontal. */
function irA(partida, farol) {
  if (farol.x !== partida.x) return farol.x > partida.x ? 1 : 3;
  return farol.y > partida.y ? 2 : 0;
}

/** Va siempre al farol con menos aceite que no esté pisando. */
export function masBajo(partida) {
  let mejor = null;
  for (const f of partida.faroles) {
    if (distancia(f, partida) > 0 && (!mejor || f.aceite < mejor.aceite)) mejor = f;
  }
  return irA(partida, mejor);
}

function permutaciones(elementos) {
  if (elementos.length < 2) return [elementos];
  return elementos.flatMap((e) => permutaciones(elementos.filter((x) => x !== e)).map((p) => [e, ...p]));
}

const RUTAS = permutaciones([0, 1, 2, 3, 4]);

/** Prueba las 120 rutas por los cinco faroles y sigue la que deja más margen; a igualdad, la más corta. */
export function planificador(partida) {
  const { faroles } = partida;
  const desde = faroles.map((f) => distancia(f, partida));
  const entre = faroles.map((f) => faroles.map((g) => distancia(f, g)));
  let mejor = null;
  let mejorNota = -Infinity;
  for (const ruta of RUTAS) {
    if (desde[ruta[0]] === 0) continue;
    let llegada = desde[ruta[0]];
    let margen = faroles[ruta[0]].aceite - llegada;
    for (let k = 1; k < ruta.length; k++) {
      llegada += entre[ruta[k - 1]][ruta[k]];
      margen = Math.min(margen, faroles[ruta[k]].aceite - llegada);
    }
    const nota = margen * 1000 - llegada;
    if (nota > mejorNota) {
      mejorNota = nota;
      mejor = ruta[0];
    }
  }
  return irA(partida, faroles[mejor]);
}

/** Como el aprendiz, pero se despista a menudo. Con la misma semilla juega siempre igual. */
function novato(semilla) {
  const azar = mulberry32((semilla ^ 0x5bd1e995) >>> 0);
  return (partida) => {
    const despistado = azar() < DESPISTE;
    const alAzar = Math.floor(azar() * 4);
    return despistado ? alAzar : masBajo(partida);
  };
}

export const RIVALES = [
  { id: 'novato', nombre: 'El novato', pista: 'Se despista a menudo.', crear: novato },
  { id: 'aprendiz', nombre: 'El aprendiz', pista: 'Va siempre al farol más bajo.', crear: () => masBajo },
  { id: 'red', nombre: 'La red', pista: 'Aprendió jugando.', crear: null },
  { id: 'maestro', nombre: 'El maestro', pista: 'Calcula 120 rutas antes de cada paso.', crear: () => planificador },
];

/** Pasos que aguanta una estrategia (partida => movimiento) en esa noche. */
export function jugarNoche(semilla, estrategia) {
  const partida = new Farolero(semilla);
  while (!partida.fin) partida.avanzar(estrategia(partida));
  return partida.paso;
}
