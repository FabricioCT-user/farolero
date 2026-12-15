import numpy as np
import pytest

from farolero.entrenar import ACCIONES, MATRICES, PRUEBA, SEMILLA_ENTRENO, VALIDACION, entrenar, transformar
from farolero.juego import LADO, Farolero


@pytest.mark.parametrize("cual", range(8))
def test_girar_la_plaza_no_cambia_el_juego(cual):
    """Jugar en la plaza girada con los movimientos girados da siempre la observación girada."""
    n = 200
    original, girada = Farolero(np.arange(n)), Farolero(np.arange(n))
    centro = LADO // 2

    def girar(q):
        return (np.einsum("ij,...j->...i", MATRICES[cual], q - centro) + centro).round().astype(int)

    girada.pos, girada.faroles = girar(original.pos), girar(original.faroles)
    rng = np.random.default_rng(cual)
    for _ in range(60):
        a = rng.integers(0, 4, n)
        original.avanzar(a)
        girada.avanzar(ACCIONES[cual][a])
        esperada = transformar(original.observar(), np.full(n, cual))
        np.testing.assert_allclose(esperada, girada.observar(), atol=1e-6)


def test_las_ocho_simetrias_son_distintas():
    assert len({m.tobytes() for m in MATRICES}) == 8
    assert all(sorted(a) == [0, 1, 2, 3] for a in ACCIONES.tolist())


def test_semillas_separadas():
    assert not set(PRUEBA) & set(VALIDACION)
    assert max(PRUEBA.max(), VALIDACION.max()) < SEMILLA_ENTRENO


def test_entrenamiento_corto_devuelve_etapas_y_curva():
    r = entrenar(total=30_000, n=64, lote=32, memoria=64_000, guardar_en=[0, 15_000], ver=lambda *a, **k: None)
    assert [p >= m for (p, _), m in zip(r["etapas"], [0, 15_000])] == [True, True]
    assert len(r["curva"]) >= 2
    assert r["mejor"][1][0]["entradas"] == 18
