import numpy as np

from farolero.juego import ACEITE_INICIAL, ENFRIA_CADA, FAROLES, LADO, MAX_PASOS, RACHA, Farolero
from farolero.rivales import planificador


def test_inicializacion_faroles_distintos_y_tablero():
    j = Farolero(np.arange(100))
    assert (j.faroles >= 0).all()
    assert (j.faroles < LADO).all()
    assert (j.pos == LADO // 2).all()
    assert (j.aceite == ACEITE_INICIAL).all()
    assert (j.paso == 0).all()
    assert not j.fin.any()

    for fila in range(j.n):
        casillas = {(int(x), int(y)) for x, y in j.faroles[fila]}
        assert len(casillas) == FAROLES


def test_paredes_limitan_movimiento():
    esperado = {
        0: [LADO // 2, 0],
        1: [LADO - 1, LADO // 2],
        2: [LADO // 2, LADO - 1],
        3: [0, LADO // 2],
    }
    for accion, borde in esperado.items():
        j = Farolero([0])
        for _ in range(6):
            j.avanzar([accion])
            assert (j.pos[0] >= 0).all() and (j.pos[0] < LADO).all()
        assert j.pos[0].tolist() == borde


def test_consumo_y_viento():
    j = Farolero(np.arange(80))
    sin_viento = 0
    con_viento = 0

    for _ in range(5):
        antes = j.aceite.copy()
        j.avanzar(np.zeros(j.n, dtype=np.int64))
        for fila in range(j.n):
            pisado = (j.faroles[fila] == j.pos[fila]).all(axis=1)
            no_pisados = ~pisado
            diff = antes[fila, no_pisados] - j.aceite[fila, no_pisados]
            assert ((diff == 1) | (diff == 1 + RACHA)).all()
            rachas = int((diff == 1 + RACHA).sum())
            assert rachas <= 1
            if rachas == 0:
                sin_viento += 1
            else:
                con_viento += 1

    assert sin_viento > 0
    assert con_viento > 0


def _camino_a(origen, destino):
    acciones = []
    dx = int(destino[0] - origen[0])
    dy = int(destino[1] - origen[1])
    acciones.extend([1 if dx > 0 else 3] * abs(dx))
    acciones.extend([2 if dy > 0 else 0] * abs(dy))
    return acciones


def test_rellenado_hasta_capacidad_inicial_y_reducida():
    j = Farolero([42])
    acciones = _camino_a(j.pos[0], j.faroles[0, 0])
    assert len(acciones) > 0
    for a in acciones:
        j.avanzar([a])
    assert j.pos[0].tolist() == j.faroles[0, 0].tolist()
    assert j.aceite[0, 0] == j.capacidad()[0]

    j = Farolero([7])
    rellenado_reducido = False
    while not j.fin[0]:
        j.avanzar(planificador(j))
        pisado = (j.faroles[0] == j.pos[0]).all(axis=1)
        if pisado.any() and j.paso[0] >= ENFRIA_CADA:
            cap = int(j.capacidad()[0])
            assert cap < ACEITE_INICIAL
            assert (j.aceite[0, pisado] == cap).all()
            assert (j.aceite[0] <= cap).all()
            rellenado_reducido = True
            break
    assert rellenado_reducido


def test_descenso_capacidad_cada_15_pasos():
    j = Farolero([7])
    while j.paso[0] < 46 and not j.fin[0]:
        esperada = max(ACEITE_INICIAL - int(j.paso[0]) // ENFRIA_CADA, 1)
        assert int(j.capacidad()[0]) == esperada
        j.avanzar(planificador(j))
    assert int(j.paso[0]) >= 46
    assert int(j.capacidad()[0]) == ACEITE_INICIAL - 3

    j.paso[0] = ACEITE_INICIAL * ENFRIA_CADA + 50
    assert int(j.capacidad()[0]) == 1


def test_fin_al_apagarse_y_partida_acabada_no_cambia():
    j = Farolero([0])
    ocupadas = {(int(x), int(y)) for x, y in j.faroles[0]}
    par = next(
        ((x, y), (x + 1, y))
        for y in range(LADO)
        for x in range(LADO - 1)
        if (x, y) not in ocupadas and (x + 1, y) not in ocupadas
    )
    for a in _camino_a(j.pos[0], par[0]):
        j.avanzar([a])

    paso = 0
    while not j.fin[0]:
        assert not (j.aceite[0] == 0).any()
        j.avanzar([1 if paso % 2 == 0 else 3])
        paso += 1
        assert paso <= MAX_PASOS

    assert j.fin[0]
    assert (j.aceite[0] == 0).any()

    pos = j.pos.copy()
    faroles = j.faroles.copy()
    aceite = j.aceite.copy()
    paso_fin = j.paso.copy()
    fin = j.fin.copy()
    rng = j.rng.copy()
    obs = j.observar().copy()

    for a in range(4):
        res = j.avanzar([a])
        assert res[0]
        assert np.array_equal(j.pos, pos)
        assert np.array_equal(j.faroles, faroles)
        assert np.array_equal(j.aceite, aceite)
        assert np.array_equal(j.paso, paso_fin)
        assert np.array_equal(j.fin, fin)
        assert np.array_equal(j.rng, rng)
        assert np.array_equal(j.observar(), obs)


def test_reiniciar_solo_toca_filas_pedidas():
    j = Farolero(np.arange(6))
    for _ in range(10):
        j.avanzar(planificador(j))

    fijas = [0, 2, 3, 5]
    pedidas = [1, 4]
    pos_fijas = j.pos[fijas].copy()
    faroles_fijas = j.faroles[fijas].copy()
    aceite_fijas = j.aceite[fijas].copy()
    paso_fijas = j.paso[fijas].copy()
    fin_fijas = j.fin[fijas].copy()
    rng_fijas = j.rng[fijas].copy()
    rng_pedidas = j.rng[pedidas].copy()

    j.reiniciar([])
    assert np.array_equal(j.pos[fijas], pos_fijas)
    assert np.array_equal(j.paso[fijas], paso_fijas)

    j.reiniciar(pedidas)
    assert np.array_equal(j.pos[fijas], pos_fijas)
    assert np.array_equal(j.faroles[fijas], faroles_fijas)
    assert np.array_equal(j.aceite[fijas], aceite_fijas)
    assert np.array_equal(j.paso[fijas], paso_fijas)
    assert np.array_equal(j.fin[fijas], fin_fijas)
    assert np.array_equal(j.rng[fijas], rng_fijas)

    assert (j.pos[pedidas] == LADO // 2).all()
    assert (j.aceite[pedidas] == ACEITE_INICIAL).all()
    assert (j.paso[pedidas] == 0).all()
    assert not j.fin[pedidas].any()
    assert not np.array_equal(j.rng[pedidas], rng_pedidas)
    for fila in pedidas:
        assert len({(int(x), int(y)) for x, y in j.faroles[fila]}) == FAROLES


def test_independencia_del_tamano_de_lote():
    semillas = [3, 17, 42, 1001]
    lote_exacto = Farolero(semillas)
    lote_grande = Farolero([99, 3, 88, 17, 77, 42, 66, 1001, 55])
    individuales = [Farolero([s]) for s in semillas]
    indices_grande = [1, 3, 5, 7]

    rng = np.random.default_rng(2026)
    for _ in range(80):
        acciones = rng.integers(0, 4, len(semillas))
        acciones_grandes = np.zeros(lote_grande.n, dtype=np.int64)
        acciones_grandes[indices_grande] = acciones

        lote_exacto.avanzar(acciones)
        lote_grande.avanzar(acciones_grandes)
        for idx, (ind, g_idx) in enumerate(zip(individuales, indices_grande)):
            ind.avanzar([acciones[idx]])
            assert np.array_equal(lote_exacto.pos[idx], ind.pos[0])
            assert np.array_equal(lote_exacto.faroles[idx], ind.faroles[0])
            assert np.array_equal(lote_exacto.aceite[idx], ind.aceite[0])
            assert lote_exacto.paso[idx] == ind.paso[0]
            assert lote_exacto.fin[idx] == ind.fin[0]
            assert np.array_equal(lote_exacto.observar()[idx], ind.observar()[0])

            assert np.array_equal(lote_grande.pos[g_idx], ind.pos[0])
            assert np.array_equal(lote_grande.aceite[g_idx], ind.aceite[0])
            assert lote_grande.paso[g_idx] == ind.paso[0]
            assert lote_grande.fin[g_idx] == ind.fin[0]
