"""Double DQN: la red aprende cuánto vale cada movimiento jugando cientos de partidas a la vez.

    python -m farolero.entrenar            # entrenamiento completo
    python -m farolero.entrenar --pasos 200000 --salida /tmp/prueba.json
"""

import argparse
import json
import time
from pathlib import Path

import numpy as np

from .juego import FAROLES, MOVIMIENTOS, Farolero
from .red import Red
from .rivales import azar, evaluar, mas_bajo, planificador

# Tres grupos de semillas que no se mezclan: entrenar, elegir el modelo y medirlo al final.
SEMILLA_ENTRENO = 1_000_000_000
VALIDACION = np.arange(2_000_000, 2_000_500)
PRUEBA = np.arange(1, 2_001)


def politica(red):
    return lambda j: red(j.observar()).argmax(axis=1)


def _simetrias():
    """Las 8 formas de girar y reflejar la plaza: matriz de cada una y a qué movimiento pasa cada movimiento."""
    giro, espejo = np.array([[0, -1], [1, 0]]), np.array([[-1, 0], [0, 1]])
    matrices = [np.linalg.matrix_power(giro, k) @ e for e in (np.eye(2, dtype=int), espejo) for k in range(4)]
    acciones = [[int((MOVIMIENTOS == m @ v).all(axis=1).argmax()) for v in MOVIMIENTOS] for m in matrices]
    return np.array(matrices, dtype=np.float32), np.array(acciones)


MATRICES, ACCIONES = _simetrias()


def transformar(obs, cual):
    """Aplica a cada observación la simetría que le toca."""
    m = MATRICES[cual]
    r = obs.copy()
    for i in range(0, FAROLES * 3, 3):
        r[:, i:i + 2] = np.einsum("nij,nj->ni", m, obs[:, i:i + 2])
    p = FAROLES * 3
    r[:, p:p + 2] = np.einsum("nij,nj->ni", m, obs[:, p:p + 2] - 0.5) + 0.5
    return r


def entrenar(total=20_000_000, n=256, lote=512, gamma=0.99, lr=5e-4, capas=(256, 256), adelante=3,
             memoria=1_000_000, por_ciclo=4, semilla=0, guardar_en=(), cada=500_000, ver=print):
    """Devuelve la red en los momentos `guardar_en`, la mejor en validación y la curva de aprendizaje.

    `adelante` es cuántos pasos reales se miran antes de fiarse de la estimación de la red.
    """
    rng = np.random.default_rng(semilla)
    j = Farolero(SEMILLA_ENTRENO + semilla * 10_000 + np.arange(n))
    obs = j.observar()
    red = Red((obs.shape[1], *capas, 4), rng)
    lenta = Red((obs.shape[1], *capas, 4), rng)
    lenta.copiar_de(red)

    # Memoria circular de (instante, partida), para poder seguir una partida varios pasos.
    largo = memoria // n
    mo = np.zeros((largo, n, obs.shape[1]), np.float32)
    ma = np.zeros((largo, n), np.int64)
    mf = np.zeros((largo, n), bool)

    guardar_en = sorted(guardar_en)
    etapas, curva = [], []
    mejor, mejor_media = None, -1.0
    inicio = time.time()

    for ciclo, pasos in enumerate(range(0, total + 1, n)):
        # Se guarda y se mide la red lenta: es una media de las últimas versiones y juega más regular.
        if guardar_en and pasos >= guardar_en[0]:
            etapas.append((pasos, lenta.exportar()))
            guardar_en.pop(0)
        if pasos // cada != (pasos - n) // cada or pasos + n > total:
            media = float(evaluar(politica(lenta), VALIDACION).mean())
            curva.append((pasos, round(media, 1)))
            if media > mejor_media:
                mejor, mejor_media = (pasos, lenta.exportar()), media
            ver(f"{pasos:>10,} pasos  {media:6.1f} de media  {time.time() - inicio:5.0f} s", flush=True)

        avance = pasos / total
        eps = max(0.02, 1 - avance / 0.1)
        a = red(obs).argmax(axis=1)
        a = np.where(rng.random(n) < eps, rng.integers(0, 4, n), a)
        fin = j.avanzar(a).copy()
        k = ciclo % largo
        mo[k], ma[k], mf[k] = obs, a, fin
        j.reiniciar(np.flatnonzero(fin))
        obs = j.observar()

        hay = min(ciclo + 1, largo)
        if hay * n < 20_000:
            continue
        for _ in range(por_ciclo):
            t = ciclo - rng.integers(adelante, hay, lote)
            e = rng.integers(0, n, lote)
            # La única recompensa es -1 cuando se apaga un farol, descontada por lo que tardó.
            objetivo = np.zeros(lote, np.float32)
            sigue = np.ones(lote, bool)
            for i in range(adelante):
                cae = sigue & mf[(t + i) % largo, e]
                objetivo[cae] = -(gamma**i)
                sigue &= ~cae
            cual = rng.integers(0, 8, lote)
            s = transformar(mo[(t + adelante) % largo, e], cual)
            futuro = lenta(s)[np.arange(lote), red(s).argmax(axis=1)]
            objetivo = np.where(sigue, gamma**adelante * np.minimum(futuro, 0), objetivo)

            accion = ACCIONES[cual, ma[t % largo, e]]
            acts = red.activaciones(transformar(mo[t % largo, e], cual))
            d = np.zeros_like(acts[-1])
            error = acts[-1][np.arange(lote), accion] - objetivo
            d[np.arange(lote), accion] = np.clip(error, -1, 1) / lote
            red.adam(red.gradiente(acts, d), lr * (1 - 0.97 * avance))
            lenta.copiar_de(red, 0.005)
    return {"etapas": etapas, "mejor": mejor, "curva": curva}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pasos", type=int, default=20_000_000)
    ap.add_argument("--semilla", type=int, default=0)
    ap.add_argument("--gamma", type=float, default=0.99)
    ap.add_argument("--capas", type=int, nargs="+", default=[256, 256])
    ap.add_argument("--adelante", type=int, default=3)
    ap.add_argument("--salida", type=Path, default=Path("web/modelo.json"))
    o = ap.parse_args()

    r = entrenar(o.pasos, gamma=o.gamma, semilla=o.semilla, capas=o.capas, adelante=o.adelante,
                 guardar_en=[0] + [int(o.pasos * x) for x in (0.025, 0.05, 0.1, 0.25)])
    etapas = []
    for pasos, capas in [*r["etapas"], r["mejor"]]:
        media = float(evaluar(politica(Red.importar(capas)), PRUEBA).mean())
        etapas.append({"pasos": pasos, "media": round(media, 1), "capas": capas})
        print(f"etapa {pasos:>10,}: {media:.1f}")
    rivales = {"azar": azar(np.random.default_rng(0)), "mas_bajo": mas_bajo, "planificador": planificador}
    medias = {k: round(float(evaluar(p, PRUEBA).mean()), 1) for k, p in rivales.items()}
    print(medias)
    o.salida.write_text(json.dumps({"partidas_de_prueba": len(PRUEBA), "rivales": medias,
                                    "curva": r["curva"], "etapas": etapas}, separators=(",", ":")))


if __name__ == "__main__":
    main()
