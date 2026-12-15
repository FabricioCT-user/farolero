import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Farolero } from '../web/juego.js';
import { decidir, valores } from '../web/red.js';
import { analizar, mapaDeValor, numeroDeNoche, semillaDelDia } from '../web/analisis.js';

const modelo = JSON.parse(await readFile(new URL('../web/modelo.json', import.meta.url), 'utf8'));
const capas = modelo.etapas.at(-1).capas;

test('mapa normaliza 49 valores y no muta la partida ni produce NaN constante', () => {
  const p = new Farolero(42);
  const antes = JSON.stringify({ x: p.x, y: p.y, paso: p.paso, faroles: p.faroles });
  const mapa = mapaDeValor(capas, p);
  assert.equal(mapa.length, 49);
  assert.ok([...mapa].every((v) => Number.isFinite(v) && v >= 0 && v <= 1));
  const orden = [...p.faroles].sort((a, b) => a.aceite - b.aceite);
  const brutos = Array.from({ length: 49 }, (_, indice) => {
    const x = indice % 7;
    const y = Math.floor(indice / 7);
    const entrada = orden.flatMap((f) => [(f.x - x) / 6, (f.y - y) / 6, f.aceite / 40]);
    entrada.push(x / 6, y / 6, p.capacidad / 40);
    return Math.max(...valores(capas, entrada));
  });
  const minimo = Math.min(...brutos);
  const maximo = Math.max(...brutos);
  assert.ok([...mapa].every((v, i) => Math.abs(v - (brutos[i] - minimo) / (maximo - minimo)) < 1e-12));
  assert.equal(JSON.stringify({ x: p.x, y: p.y, paso: p.paso, faroles: p.faroles }), antes);
  const constante = [{ entradas: 18, salidas: 4, pesos: Array(72).fill(0), sesgos: [3, 3, 3, 3] }];
  assert.ok([...mapaDeValor(constante, p)].every((v) => !Number.isNaN(v)));
});

test('analizar reproduce pasos y aceites, y reporta momentos válidos', () => {
  const seed = 91;
  const acciones = Array.from({ length: 400 }, (_, i) => (i * 3 + 1) % 4);
  const resultado = analizar(capas, seed, acciones);
  const p = new Farolero(seed);
  const aceites = [];
  for (const a of resultado.pasos) { p.avanzar(a); aceites.push(p.faroles.map((f) => f.aceite)); }
  assert.deepEqual(resultado.pasos, acciones.slice(0, resultado.pasos.length));
  assert.deepEqual(resultado.aceites, aceites);
  assert.equal(resultado.apagado, p.faroles.findIndex((f) => f.aceite === 0));
  assert.ok(resultado.momentos.length <= 3);
  assert.ok(resultado.momentos.every((m) => m.coste >= 0));
  assert.ok(resultado.momentos.every((m, i, xs) => i === 0 || xs[i - 1].coste >= m.coste));
});

test('seguir la red no produce momentos', () => {
  const p = new Farolero(27);
  const acciones = [];
  while (!p.fin) { const a = decidir(capas, p.observar()); acciones.push(a); p.avanzar(a); }
  assert.deepEqual(analizar(capas, 27, acciones).momentos, []);
});

test('semilla diaria estable y diferente en 366 días consecutivos', () => {
  const base = new Date(2026, 0, 1, 12);
  const semillas = new Set();
  for (let i = 0; i < 366; i++) {
    const fecha = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12);
    assert.equal(semillaDelDia(fecha), semillaDelDia(new Date(fecha.getTime())));
    semillas.add(semillaDelDia(fecha));
  }
  assert.equal(semillas.size, 366);
});

test('número de noche avanza por calendario local, incluso con DST', () => {
  assert.equal(numeroDeNoche(new Date(2026, 11, 15, 12)), 1);
  assert.equal(numeroDeNoche(new Date(2027, 0, 1, 12)), 18);
  assert.equal(numeroDeNoche(new Date(2027, 1, 1, 12)), 49);
  const inicio = new Date(2027, 2, 27, 12);
  const siguiente = new Date(2027, 2, 28, 12);
  assert.equal(numeroDeNoche(siguiente) - numeroDeNoche(inicio), 1);
});

