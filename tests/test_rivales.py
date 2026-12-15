import numpy as np

from farolero.juego import MAX_PASOS
from farolero.rivales import azar, evaluar, mas_bajo, planificador


def test_jerarquia_de_rivales():
    semillas = np.arange(1, 201)

    pasos_azar = evaluar(azar(np.random.default_rng(0)), semillas)
    pasos_mas_bajo = evaluar(mas_bajo, semillas)
    pasos_planificador = evaluar(planificador, semillas)

    for pasos in (pasos_azar, pasos_mas_bajo, pasos_planificador):
        assert len(pasos) == len(semillas)
        assert (pasos >= 1).all() and (pasos <= MAX_PASOS).all()

    assert np.array_equal(pasos_mas_bajo, evaluar(mas_bajo, semillas))
    assert np.array_equal(pasos_planificador, evaluar(planificador, semillas))

    assert float(pasos_planificador.mean()) > float(pasos_mas_bajo.mean()) > float(pasos_azar.mean())
