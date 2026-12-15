// La red neuronal en el navegador: capas densas con ReLU. Los pesos vienen de modelo.json.

/** Valor que la red da a cada movimiento: [arriba, derecha, abajo, izquierda]. */
export function valores(capas, entrada) {
  let v = entrada;
  capas.forEach(({ entradas, salidas, pesos, sesgos }, n) => {
    const s = new Array(salidas);
    for (let j = 0; j < salidas; j++) {
      let suma = sesgos[j];
      for (let i = 0; i < entradas; i++) suma += v[i] * pesos[i * salidas + j];
      s[j] = n < capas.length - 1 ? Math.max(suma, 0) : suma;
    }
    v = s;
  });
  return v;
}

export function decidir(capas, entrada) {
  const q = valores(capas, entrada);
  return q.indexOf(Math.max(...q));
}
