"""Reglas de Farolero, vectorizadas: cada fila es una partida independiente.

La versión de la web (web/juego.js) sigue exactamente las mismas reglas y el mismo
generador aleatorio, así que una semilla produce la misma partida en los dos lados.
"""

import numpy as np

LADO = 7            # tablero de 7 x 7
FAROLES = 5
ACEITE_INICIAL = 40  # capacidad de cada farol al anochecer
ENFRIA_CADA = 15    # cada tantos pasos la capacidad baja 1
VIENTO = 0.15       # probabilidad de racha en cada paso
RACHA = 3           # aceite extra que quita una racha
MAX_PASOS = 1000

# arriba, derecha, abajo, izquierda
MOVIMIENTOS = np.array([[0, -1], [1, 0], [0, 1], [-1, 0]])


def mulberry32(estado):
    """Un paso de mulberry32 sobre un array uint32. Devuelve (estado nuevo, número en [0, 1))."""
    estado = (estado + np.uint32(0x6D2B79F5)).astype(np.uint32)
    t = (estado ^ (estado >> np.uint32(15))) * (estado | np.uint32(1))
    t ^= t + (t ^ (t >> np.uint32(7))) * (t | np.uint32(61))
    t ^= t >> np.uint32(14)
    return estado, t / 4294967296.0


class Farolero:
    def __init__(self, semillas):
        semillas = np.atleast_1d(np.asarray(semillas, dtype=np.uint32))
        self.n = len(semillas)
        self.rng = semillas.copy()
        self.pos = np.zeros((self.n, 2), dtype=np.int64)
        self.faroles = np.zeros((self.n, FAROLES, 2), dtype=np.int64)
        self.aceite = np.zeros((self.n, FAROLES), dtype=np.int64)
        self.paso = np.zeros(self.n, dtype=np.int64)
        self.fin = np.zeros(self.n, dtype=bool)
        self._colocar(np.arange(self.n))

    def _azar(self, filas):
        self.rng[filas], r = mulberry32(self.rng[filas])
        return r

    def _colocar(self, filas):
        """Reparte los faroles en casillas distintas (Fisher-Yates parcial) y empieza en el centro."""
        casillas = np.tile(np.arange(LADO * LADO), (len(filas), 1))
        k = np.arange(len(filas))
        for i in range(FAROLES):
            j = i + (self._azar(filas) * (LADO * LADO - i)).astype(np.int64)
            elegido = casillas[k, j].copy()
            casillas[k, j] = casillas[k, i]
            casillas[k, i] = elegido
            self.faroles[filas, i, 0] = elegido % LADO
            self.faroles[filas, i, 1] = elegido // LADO
        self.pos[filas] = LADO // 2
        self.aceite[filas] = ACEITE_INICIAL
        self.paso[filas] = 0
        self.fin[filas] = False

    def reiniciar(self, filas):
        """Partida nueva en esas filas, continuando su secuencia aleatoria."""
        if len(filas):
            self._colocar(np.asarray(filas))

    def capacidad(self):
        return np.maximum(ACEITE_INICIAL - self.paso // ENFRIA_CADA, 1)

    def avanzar(self, acciones):
        """Mueve, consume aceite, sopla el viento y rellena el farol pisado. Devuelve `fin`."""
        viva = ~self.fin
        destino = np.clip(self.pos + MOVIMIENTOS[acciones], 0, LADO - 1)
        self.pos = np.where(viva[:, None], destino, self.pos)
        self.paso += viva
        self.aceite -= viva[:, None]

        filas = np.flatnonzero(viva)
        sopla = filas[self._azar(filas) < VIENTO]
        self.aceite[sopla, (self._azar(sopla) * FAROLES).astype(np.int64)] -= RACHA

        pisado = (self.faroles == self.pos[:, None, :]).all(axis=2) & viva[:, None]
        cap = self.capacidad()[:, None]
        self.aceite = np.where(pisado, cap, np.minimum(self.aceite, cap))
        self.aceite = np.maximum(self.aceite, 0)
        self.fin |= (self.aceite == 0).any(axis=1) | (self.paso >= MAX_PASOS)
        return self.fin

    def observar(self):
        """18 números: por cada farol, de menos a más aceite, (dx, dy, aceite); y posición y capacidad."""
        orden = np.argsort(self.aceite, axis=1, kind="stable")
        f = np.take_along_axis(self.faroles, orden[:, :, None], axis=1)
        a = np.take_along_axis(self.aceite, orden, axis=1)
        d = (f - self.pos[:, None, :]) / (LADO - 1)
        por_farol = np.concatenate([d, a[:, :, None] / ACEITE_INICIAL], axis=2)
        resto = np.column_stack([self.pos / (LADO - 1), self.capacidad() / ACEITE_INICIAL])
        return np.concatenate([por_farol.reshape(self.n, -1), resto], axis=1).astype(np.float32)
