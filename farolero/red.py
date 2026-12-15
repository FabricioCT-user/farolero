"""Red densa con ReLU, su gradiente y Adam, solo con NumPy."""

import numpy as np


class Red:
    def __init__(self, tamanos, rng):
        self.p = []
        for n, m in zip(tamanos[:-1], tamanos[1:]):
            self.p.append((rng.normal(size=(n, m)) * np.sqrt(2 / n)).astype(np.float32))  # inicialización He
            self.p.append(np.zeros(m, dtype=np.float32))
        self.p[-2] *= 0.1  # valores iniciales casi planos
        self.m = [np.zeros_like(p) for p in self.p]
        self.v = [np.zeros_like(p) for p in self.p]
        self.t = 0

    def __call__(self, x):
        return self.activaciones(x)[-1]

    def activaciones(self, x):
        acts = [x]
        for i in range(0, len(self.p), 2):
            x = x @ self.p[i] + self.p[i + 1]
            if i < len(self.p) - 2:
                x = np.maximum(x, 0)
            acts.append(x)
        return acts

    def gradiente(self, acts, d):
        """Retropropaga `d`, la derivada de la pérdida respecto a la salida."""
        g = [None] * len(self.p)
        for i in range(len(self.p) - 2, -1, -2):
            entrada = acts[i // 2]
            g[i] = entrada.T @ d
            g[i + 1] = d.sum(axis=0)
            if i:
                d = (d @ self.p[i].T) * (entrada > 0)
        return g

    def adam(self, g, lr, b1=0.9, b2=0.999, eps=1e-8):
        norma = np.sqrt(sum(float((x * x).sum()) for x in g))
        escala = min(1.0, 10.0 / (norma + 1e-8))
        self.t += 1
        paso = lr * np.sqrt(1 - b2**self.t) / (1 - b1**self.t)
        for p, x, m, v in zip(self.p, g, self.m, self.v):
            x = x * escala
            m += (1 - b1) * (x - m)
            v += (1 - b2) * (x * x - v)
            p -= (paso * m / (np.sqrt(v) + eps)).astype(np.float32)

    def copiar_de(self, otra, tau=1.0):
        for p, q in zip(self.p, otra.p):
            p += tau * (q - p)

    def exportar(self):
        return [{"entradas": w.shape[0], "salidas": w.shape[1],
                 "pesos": [round(float(x), 5) for x in w.ravel()],
                 "sesgos": [round(float(x), 5) for x in b]}
                for w, b in zip(self.p[::2], self.p[1::2])]

    @classmethod
    def importar(cls, capas):
        red = cls.__new__(cls)
        red.p = []
        for c in capas:
            red.p.append(np.array(c["pesos"], dtype=np.float32).reshape(c["entradas"], c["salidas"]))
            red.p.append(np.array(c["sesgos"], dtype=np.float32))
        return red
