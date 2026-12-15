import json
import math
from pathlib import Path

from farolero.entrenar import PRUEBA, politica
from farolero.red import Red
from farolero.rivales import evaluar

RAIZ = Path(__file__).resolve().parents[1]


def test_formato_y_reevaluacion_modelo():
    modelo = json.loads((RAIZ / "web" / "modelo.json").read_text(encoding="utf-8"))

    assert modelo["partidas_de_prueba"] == len(PRUEBA)

    rivales = modelo["rivales"]
    assert set(rivales.keys()) == {"azar", "mas_bajo", "planificador"}
    for valor in rivales.values():
        assert isinstance(valor, (int, float))
        assert math.isfinite(valor) and valor > 0

    curva = modelo["curva"]
    assert isinstance(curva, list) and len(curva) >= 1
    paso_prev = -1
    for punto in curva:
        assert isinstance(punto, list) and len(punto) == 2
        pasos, media = punto
        assert isinstance(pasos, int) and pasos >= paso_prev
        assert isinstance(media, (int, float)) and math.isfinite(media) and media > 0
        paso_prev = pasos

    etapas = modelo["etapas"]
    assert isinstance(etapas, list) and len(etapas) >= 1
    for etapa in etapas:
        assert isinstance(etapa["pasos"], int) and etapa["pasos"] >= 0
        assert isinstance(etapa["media"], (int, float)) and math.isfinite(etapa["media"]) and etapa["media"] > 0
        capas = etapa["capas"]
        assert isinstance(capas, list) and len(capas) >= 1
        assert capas[0]["entradas"] == 18
        assert capas[-1]["salidas"] == 4
        for idx, capa in enumerate(capas):
            entradas, salidas = capa["entradas"], capa["salidas"]
            assert isinstance(entradas, int) and entradas > 0
            assert isinstance(salidas, int) and salidas > 0
            assert len(capa["pesos"]) == entradas * salidas
            assert len(capa["sesgos"]) == salidas
            assert all(math.isfinite(w) for w in capa["pesos"])
            assert all(math.isfinite(b) for b in capa["sesgos"])
            if idx > 0:
                assert capas[idx - 1]["salidas"] == entradas

    ultima = etapas[-1]
    red = Red.importar(ultima["capas"])
    media_real = float(evaluar(politica(red), PRUEBA).mean())
    assert abs(media_real - ultima["media"]) <= 1.5
