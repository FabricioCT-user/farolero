import numpy as np

from farolero.red import Red


def test_gradiente_contra_diferencias_finitas():
    rng = np.random.default_rng(7)
    red = Red((6, 10, 6, 4), rng)
    red.p = [p.astype(np.float64) for p in red.p]
    for i in range(1, len(red.p), 2):
        red.p[i] = rng.normal(scale=0.3, size=red.p[i].shape)

    x = rng.normal(size=(5, 6))
    objetivo = rng.normal(size=(5, 4))

    acts = red.activaciones(x)
    for capa in acts[1:-1]:
        assert np.min(np.abs(capa[capa != 0])) > 1e-3

    d = acts[-1] - objetivo
    grads = red.gradiente(acts, d)

    eps = 1e-6
    for idx, p in enumerate(red.p):
        numerico = np.zeros_like(p)
        it = np.nditer(p, flags=["multi_index"], op_flags=["readwrite"])
        while not it.finished:
            mi = it.multi_index
            orig = p[mi]
            p[mi] = orig + eps
            lp = 0.5 * float(((red(x) - objetivo) ** 2).sum())
            p[mi] = orig - eps
            lm = 0.5 * float(((red(x) - objetivo) ** 2).sum())
            p[mi] = orig
            numerico[mi] = (lp - lm) / (2 * eps)
            it.iternext()
        assert np.allclose(grads[idx], numerico, rtol=1e-5, atol=1e-6)


def test_exportar_e_importar_conserva_salida():
    rng = np.random.default_rng(11)
    red = Red((18, 32, 4), rng)
    for i in range(1, len(red.p), 2):
        red.p[i] = rng.normal(scale=0.2, size=red.p[i].shape).astype(np.float32)

    capas = red.exportar()
    assert len(capas) == 2
    for capa, w, b in zip(capas, red.p[::2], red.p[1::2]):
        assert capa["entradas"] == w.shape[0]
        assert capa["salidas"] == w.shape[1]
        assert len(capa["pesos"]) == w.size
        assert len(capa["sesgos"]) == b.size

    importada = Red.importar(capas)
    x = rng.normal(size=(16, 18)).astype(np.float32)
    assert np.allclose(red(x), importada(x), atol=1e-4)

    reimportada = Red.importar(importada.exportar())
    assert np.array_equal(importada(x), reimportada(x))


def test_adam_reduce_perdida():
    rng = np.random.default_rng(123)
    red = Red((4, 16, 2), rng)
    x = rng.normal(size=(32, 4)).astype(np.float32)
    objetivo = np.column_stack([x[:, 0] - x[:, 1], 0.5 * x[:, 2] + x[:, 3]]).astype(np.float32)

    inicial = float(((red(x) - objetivo) ** 2).mean())
    for _ in range(200):
        acts = red.activaciones(x)
        d = (2.0 / len(x)) * (acts[-1] - objetivo)
        red.adam(red.gradiente(acts, d), lr=1e-2)
    final = float(((red(x) - objetivo) ** 2).mean())

    assert final < inicial * 0.05
