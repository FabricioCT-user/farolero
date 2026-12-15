import { Farolero } from "../web/juego.js";
import { decidir, valores } from "../web/red.js";

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const entrada = JSON.parse(Buffer.concat(chunks).toString("utf8"));

function estado(j) {
  return {
    pos: [j.x, j.y],
    aceite: j.faroles.map((f) => f.aceite),
    faroles: j.faroles.map((f) => [f.x, f.y]),
    paso: j.paso,
    fin: j.fin,
    obs: j.observar(),
  };
}

const trazas = (entrada.partidas ?? []).map(({ semilla, acciones }) => {
  const j = new Farolero(semilla);
  const pasos = [estado(j)];
  for (const a of acciones) {
    j.avanzar(a);
    pasos.push(estado(j));
  }
  return pasos;
});

const red = (entrada.red ?? []).map(({ capas, entradas }) =>
  entradas.map((x) => ({ valores: valores(capas, x), movimiento: decidir(capas, x) })),
);

process.stdout.write(JSON.stringify({ trazas, red }));
