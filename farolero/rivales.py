"""Jugadores sin aprendizaje, para tener con qué comparar."""

import numpy as np

from .juego import FAROLES, LADO, Farolero


def azar(rng):
    return lambda j: rng.integers(0, 4, j.n)


def _ir_a(j, objetivo):
    """Un paso hacia el objetivo, primero en horizontal. Si ya está encima, se queda cerca."""
    d = j.faroles[np.arange(j.n), objetivo] - j.pos
    h = np.where(d[:, 0] > 0, 1, 3)
    v = np.where(d[:, 1] > 0, 2, 0)
    return np.where(d[:, 0] != 0, h, v)


def _distancias(j):
    return np.abs(j.faroles - j.pos[:, None, :]).sum(axis=2)


def mas_bajo(j):
    """Va siempre al farol con menos aceite que no esté pisando."""
    return _ir_a(j, np.where(_distancias(j) == 0, 10**6, j.aceite).argmin(axis=1))


def _permutaciones():
    from itertools import permutations
    return np.array(list(permutations(range(FAROLES))))


PERMUTACIONES = _permutaciones()


def planificador(j):
    """Prueba las 120 rutas que visitan los cinco faroles y sigue la que deja más margen.

    El margen de una ruta es el aceite que le queda al farol más apurado cuando se llega a él,
    sin contar el viento. A igualdad de margen, la más corta.
    """
    P = PERMUTACIONES
    d0 = _distancias(j)
    dd = np.abs(j.faroles[:, :, None, :] - j.faroles[:, None, :, :]).sum(axis=3)
    llegada = d0[:, P[:, 0]]
    margen = np.where(llegada == 0, 10**6, j.aceite[:, P[:, 0]] - llegada)
    for k in range(1, FAROLES):
        llegada = llegada + dd[:, P[:, k - 1], P[:, k]]
        margen = np.minimum(margen, j.aceite[:, P[:, k]] - llegada)
    margen = np.where(d0[:, P[:, 0]] == 0, -(10**6), margen)  # el que ya pisa no es destino
    mejor = (margen * 1000 - llegada).argmax(axis=1)
    return _ir_a(j, P[mejor, 0])


def evaluar(politica, semillas):
    """Pasos que aguanta la política en cada semilla."""
    j = Farolero(semillas)
    while not j.fin.all():
        j.avanzar(politica(j))
    return j.paso.copy()


__all__ = ["LADO", "azar", "evaluar", "mas_bajo", "planificador"]
