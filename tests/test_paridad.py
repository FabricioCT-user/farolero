import json
import os
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

from farolero.juego import Farolero
from farolero.red import Red
from farolero.rivales import evaluar, mas_bajo, planificador

RAIZ = Path(__file__).resolve().parents[1]


def _ejecutar_node(carga):
    node = shutil.which("node") or ("/usr/bin/node" if Path("/usr/bin/node").is_file() else None)
    if node is None:
        if os.environ.get("CI"):
            pytest.fail("Node.js no está disponible en CI")
        pytest.skip("Node.js no está disponible en local")
    res = subprocess.run(
        [node, str(RAIZ / "tests" / "traza.mjs")],
        input=json.dumps(carga),
        text=True,
        capture_output=True,
        check=True,
    )
    return json.loads(res.stdout)


def _estado_py(j):
    return {
        "pos": [int(j.pos[0, 0]), int(j.pos[0, 1])],
        "aceite": [int(x) for x in j.aceite[0]],
        "faroles": [[int(x), int(y)] for x, y in j.faroles[0]],
        "paso": int(j.paso[0]),
        "fin": bool(j.fin[0]),
        "obs": j.observar()[0].tolist(),
    }


def _trazar_python(semilla, acciones=None):
    j = Farolero([semilla])
    traza = [_estado_py(j)]
    acciones_usadas = []
    if acciones is not None:
        for a in acciones:
            j.avanzar([a])
            acciones_usadas.append(int(a))
            traza.append(_estado_py(j))
    else:
        while not j.fin[0]:
            a = int(planificador(j)[0])
            j.avanzar([a])
            acciones_usadas.append(a)
            traza.append(_estado_py(j))
        for a in (0, 1):
            j.avanzar([a])
            acciones_usadas.append(a)
            traza.append(_estado_py(j))
    return acciones_usadas, traza


def test_paridad_juego_python_y_js():
    semillas_especiales = [0, 1, 2**31, 2**32 - 1]
    semillas_azar = [*semillas_especiales, 2, 7, 13, 42, 99, 255, 1024, 65535, 1_000_000, 2**31 - 1, 2**31 + 1,
                     2**32 - 2, *range(100, 114)]
    semillas_plan = [*semillas_especiales, *range(200, 216)]
    assert len(set(semillas_azar) | set(semillas_plan)) >= 40

    rng = np.random.default_rng(12345)
    partidas = []
    trazas_py = []

    for s in semillas_azar:
        acciones = rng.integers(0, 4, 120).tolist()
        usadas, traza = _trazar_python(s, acciones)
        partidas.append({"semilla": int(s), "acciones": usadas})
        trazas_py.append((s, "azar", traza))

    for s in semillas_plan:
        usadas, traza = _trazar_python(s)
        partidas.append({"semilla": int(s), "acciones": usadas})
        trazas_py.append((s, "planificador", traza))

    trazas_js = _ejecutar_node({"partidas": partidas})["trazas"]
    assert len(trazas_js) == len(trazas_py)

    for (semilla, modo, py_pasos), js_pasos in zip(trazas_py, trazas_js):
        assert len(js_pasos) == len(py_pasos), f"Longitud distinta en semilla {semilla} ({modo})"
        for t, (py, js) in enumerate(zip(py_pasos, js_pasos)):
            assert js["pos"] == py["pos"], f"pos distinta en semilla {semilla} ({modo}) paso {t}"
            assert js["aceite"] == py["aceite"], f"aceite distinto en semilla {semilla} ({modo}) paso {t}"
            assert js["faroles"] == py["faroles"], f"faroles distintos en semilla {semilla} ({modo}) paso {t}"
            assert js["paso"] == py["paso"], f"paso distinto en semilla {semilla} ({modo}) paso {t}"
            assert js["fin"] == py["fin"], f"fin distinto en semilla {semilla} ({modo}) paso {t}"
            assert np.allclose(js["obs"], py["obs"], rtol=0, atol=1e-6), (
                f"obs distinta en semilla {semilla} ({modo}) paso {t}"
            )


def test_paridad_red_python_y_js():
    modelo = json.loads((RAIZ / "web" / "modelo.json").read_text(encoding="utf-8"))

    observaciones = []
    for s in range(1, 9):
        j = Farolero([s])
        observaciones.append(j.observar()[0])
        while not j.fin[0]:
            j.avanzar(planificador(j))
            if int(j.paso[0]) % 10 == 0:
                observaciones.append(j.observar()[0])

    obs_np = np.asarray(observaciones, dtype=np.float32)
    entradas = obs_np.tolist()

    consultas = [{"capas": etapa["capas"], "entradas": entradas} for etapa in modelo["etapas"]]
    resultados_js = _ejecutar_node({"red": consultas})["red"]

    for idx_etapa, (etapa, res_etapa_js) in enumerate(zip(modelo["etapas"], resultados_js)):
        red = Red.importar(etapa["capas"])
        q_py = red(obs_np)
        mov_py = q_py.argmax(axis=1)
        assert len(res_etapa_js) == len(obs_np)
        for k, res_js in enumerate(res_etapa_js):
            assert np.allclose(res_js["valores"], q_py[k], rtol=0, atol=1e-3), (
                f"valores distintos en etapa {idx_etapa}, muestra {k}"
            )
            assert res_js["movimiento"] == int(mov_py[k]), (
                f"movimiento distinto en etapa {idx_etapa}, muestra {k}"
            )


def test_paridad_rivales_python_y_js():
    semillas = [0, 2**32 - 1, *range(1, 300)]
    en_js = np.array(_ejecutar_node({"rivales": semillas})["rivales"])
    np.testing.assert_array_equal(en_js[:, 0], evaluar(mas_bajo, semillas))
    np.testing.assert_array_equal(en_js[:, 1], evaluar(planificador, semillas))
