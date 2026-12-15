# Farolero

[![Pruebas](https://github.com/FabricioCT-user/farolero/actions/workflows/pruebas.yml/badge.svg)](https://github.com/FabricioCT-user/farolero/actions/workflows/pruebas.yml)
[![Versión](https://img.shields.io/github/v/release/FabricioCT-user/farolero?label=versi%C3%B3n)](https://github.com/FabricioCT-user/farolero/releases)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

Un juego de tablero de 7×7 y una red neuronal escrita desde cero en NumPy que aprende a jugarlo con Double DQN; la web reproduce exactamente las mismas partidas en JavaScript sin dependencias.

[Demo en el navegador](https://fabricioct-user.github.io/farolero/)

[![La red jugando una noche](docs/partida.webp)](https://fabricioct-user.github.io/farolero/)

En la web puedes jugar, mirar a la red o batirte en duelo con cuatro rivales, del novato al maestro. Todos juegan la misma noche que tú, y al acabar ves cuánto aguantó cada uno y las jugadas que más te costaron según la red. Cada día hay una noche nueva, igual para todo el mundo.

## Las reglas

La partida transcurre en una plaza de 7×7 casillas con cinco faroles colocados en casillas distintas al azar. El farolero empieza en el centro `(3, 3)` y todos los faroles arrancan llenos con 40 unidades de aceite.

En cada paso ocurren estas cuatro cosas por orden:

1. El farolero se mueve una casilla (arriba, derecha, abajo o izquierda; contra el borde se queda en el sitio) y el contador suma 1.
2. Todos los faroles pierden 1 unidad de aceite.
3. Con probabilidad `0,15`, una racha de viento quita 3 unidades extra a uno de los cinco faroles elegido al azar.
4. Si el farolero está sobre un farol, lo rellena hasta la capacidad actual; el resto no puede superar esa capacidad ni bajar de 0.

La capacidad máxima empieza en 40 y baja 1 cada 15 pasos (`max(40 - paso // 15, 1)`), así que a medida que avanza la noche cada visita rinde menos y el margen se estrecha. La partida termina cuando algún farol llega a 0 o al alcanzar los 1000 pasos. La puntuación son los pasos aguantados.

## Resultados

Media de pasos aguantados en las 2 000 semillas de prueba (sin usar durante el entrenamiento ni para elegir el modelo):

| Jugador | Estrategia | Media de pasos |
| --- | --- | ---: |
| Al azar | Elige una de las cuatro direcciones al azar | 34,3 |
| Al farol más bajo | Avanza hacia el farol con menos aceite que no esté pisando | 235,7 |
| Planificador | Prueba las 120 permutaciones de los cinco faroles (sin contar el viento) y sigue la que deja mayor margen mínimo; a empate, la más corta | 280,9 |
| Red (Double DQN) | Elige la acción con mayor valor Q según la red entrenada | **270,7** |

La red supera a la regla de ir siempre al farol más bajo, pero no al planificador, que conoce las reglas del juego y calcula todas las rutas en cada paso. La red no las conoce: solo ha visto partidas.

## Cómo aprende

El agente usa Double DQN implementado directamente sobre NumPy (`farolero/red.py` y `farolero/entrenar.py`), sin PyTorch ni librerías de refuerzo.

- **Entrada (18 valores)**: los cinco faroles ordenados de menos a más aceite (orden estable), con desplazamiento relativo `(dx, dy)` dividido entre 6 y aceite dividido entre 40 por cada farol (`5 × 3`), más la posición `(x, y)` del farolero dividida entre 6 y la capacidad actual dividida entre 40.
- **Red**: capas densas `18 → 256 → 256 → 4` con ReLU en las ocultas y salida lineal (un valor por dirección), inicialización He, error recortado en `[-1, 1]` y Adam con recorte de norma del gradiente a `10` (`lr` de `5e-4`, que baja linealmente hasta el 3 %).
- **Recompensa**: `-1` cuando se apaga un farol y `0` en todo lo demás. Con un descuento de `0,99`, perder dentro de `k` pasos vale `-0,99^k`: cuanto más tarde llega el apagón, más cerca de `0`. Evitar esa única penalización ya equivale a alargar la partida, sin premios inventados por rellenar.
- **Varios pasos a la vez**: cada objetivo usa 3 pasos reales de la partida antes de fiarse de la estimación de la red.
- **Simetría**: girar o reflejar la plaza no cambia el juego, así que cada transición se entrena en una de sus 8 versiones elegida al azar. `tests/test_entrenar.py` comprueba que la versión girada es exactamente la misma partida.
- **Memoria de repetición**: un millón de transiciones de 256 partidas en paralelo, con exploración ε-greedy (ε baja de `1` a `0,02` en el primer 10 % del entrenamiento). Cada 256 jugadas se hacen 4 actualizaciones con lotes de `512`.
- **Red lenta**: una media móvil de la red principal (`tau = 0,005`). La principal elige la mejor acción siguiente y la lenta la valora, que es lo que distingue a Double DQN. La lenta es también la que se evalúa y se publica.

### Lo que no funcionó

La primera versión, con dos capas de 128, se estancaba en torno a 245 pasos con cinco configuraciones distintas, y con la simetría y los objetivos de varios pasos seguía igual, también con capas de 256 y 128, cuando corté las pruebas, entre un tercio y tres cuartos del entrenamiento. Para saber si el límite era el algoritmo o la red, entrené dos redes a copiar al planificador: la de 128 se quedó en 266 pasos y la de 256 lo igualó (281). Cabía más estrategia en la red grande, así que pasé a 256 y doblé las actualizaciones por ciclo; con los dos cambios juntos la media subió a 264,3. Entrenar el doble, 40 millones de pasos, la dejó en 270,7.

## Cómo se mide

`farolero/entrenar.py` mantiene tres grupos de semillas que no se solapan:

- **Entrenamiento**: 256 entornos vectorizados a partir de `1_000_000_000 + semilla * 10_000` (cuando una partida acaba, se reinicia continuando su propia secuencia `mulberry32`).
- **Validación**: 500 semillas (`2_000_000` a `2_000_499`), evaluadas cada `500 000` pasos para registrar la curva de aprendizaje y elegir el mejor modelo.
- **Prueba**: 2 000 semillas (`1` a `2 000`), reservadas para evaluar al final los tres rivales y las etapas guardadas (al 0 %, 2,5 %, 5 %, 10 % y 25 % del entrenamiento, y la mejor red en validación) que acaban en `web/modelo.json`.

## La misma partida en Python y JavaScript

`farolero/juego.py` y `web/juego.js` implementan el mismo generador pseudoaleatorio (`mulberry32` en 32 bits sin signo), el mismo reparto inicial de faroles (Fisher-Yates parcial) y ordenación estable al construir la observación. Por eso una misma semilla produce la misma plaza, las mismas rachas de viento y el mismo vector de 18 números en ambos lenguajes. Del mismo modo, `web/red.js` ejecuta el mismo paso hacia adelante con los pesos exportados en `web/modelo.json`.

Esto se comprueba en `tests/test_paridad.py`: genera trazas en Python para al menos 40 semillas (incluidas `0`, `1`, `2^31` y `2^32 - 1`) con jugadas aleatorias y partidas completas del planificador, las ejecuta en Node mediante `tests/traza.mjs` y verifica igualdad exacta en todos los enteros (`pos`, `aceite`, `faroles`, `paso`, `fin`) y tolerancia `1e-6` en las observaciones. También compara las salidas de `farolero/red.py` y `web/red.js` sobre todas las etapas de `web/modelo.json` (tolerancia `1e-3` por la diferencia entre `float32` y `float64`) exigiendo que elijan el mismo movimiento, y comprueba que el aprendiz (al farol más bajo) y el maestro (planificador) aguantan los mismos pasos en los dos lenguajes en 301 noches.

## Cómo ejecutarlo

Requiere Python 3.11 o superior (y Node si quieres correr la comprobación de paridad con JavaScript en local).

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

**Entrenar** (40 millones de pasos por defecto, algo más de una hora en un portátil; escribe `web/modelo.json`):

```bash
python -m farolero.entrenar
```

Para una ejecución corta de prueba (hay más opciones con `--help`):

```bash
python -m farolero.entrenar --pasos 200000 --salida /tmp/prueba.json
```

**Pruebas y estilo**:

```bash
pytest
ruff check .
```

Las pruebas de la web necesitan Firefox y las de paridad, Node; si faltan, en local se saltan. GitHub las pasa todas con cada cambio y solo publica la web si salen bien.

**Abrir la web en local** (hace falta un servidor HTTP por los módulos ES y la carga de `modelo.json`):

```bash
python -m http.server -d web
```

Luego abre `http://localhost:8000` en el navegador.

## Limitaciones

- **Entrenamiento en CPU**: escribir la red en NumPy mantiene el código legible y sin dependencias, pero 40 millones de pasos tardan más de una hora en CPU y no escala bien a redes grandes.
- **Tamaño fijo del tablero**: el vector de 18 entradas asume un tablero 7×7 con 5 faroles; cambiar cualquiera de los dos parámetros exige reentrenar desde cero.
- **Varía entre semillas**: con la configuración final hice dos entrenamientos, que dieron 270,7 y 265,0 pasos en prueba. La red publicada es la que iba mejor en validación; dos repeticiones no bastan para dar un margen de error.
- **El planificador no es óptimo**: ignora el viento y que la capacidad baja durante la ruta. Es una referencia fuerte, no un techo.
- **Tamaño de `web/modelo.json`**: guarda los pesos de seis etapas para poder compararlas en la web, unos 3,2 MB sin comprimir.

## Estructura de carpetas

```text
farolero/
  juego.py          Reglas vectorizadas y generador mulberry32
  rivales.py        Políticas de referencia (azar, más bajo, planificador) y evaluación
  red.py            Red densa con ReLU, retropropagación, Adam y exportación a JSON
  entrenar.py       Bucle Double DQN, división de semillas y escritura de web/modelo.json
web/
  index.html        Página de la demo
  estilo.css        Estilos
  app.js            Modos de juego, controles, repaso y curva de aprendizaje
  vista.js          Faroles, farolero, partículas y mapa de valores en canvas
  rivales.js        Rivales del duelo, con las mismas estrategias que en Python
  luz.js            Suelo de adoquines iluminado con WebGL2
  sonido.js         Sonido sintetizado con Web Audio
  analisis.js       Repaso de la partida, mapa de valores y noche del día
  juego.js          Reglas y mulberry32 idénticos a Python
  red.js            Inferencia de la red en el navegador
  modelo.json       Curva de validación, medias de rivales y pesos por etapa
  captura.png       Imagen al compartir el enlace
  icono.svg         Icono del farol
tests/
  test_juego.py     Reglas, bordes, enfriamiento y determinismo por semilla
  test_paridad.py   Paridad entre Python y JavaScript (juego y red)
  traza.mjs         Script de Node usado por test_paridad.py
  test_red.py       Gradiente contra diferencias finitas, exportación y Adam
  test_entrenar.py  Simetrías, separación de semillas y entrenamiento corto
  test_analisis.py  Lanza las pruebas de analisis.test.mjs en Node
  test_web.py       La web en Firefox: jugar, perder, repasar, duelos y pantalla estrecha
  test_rivales.py   Orden de rendimiento entre rivales
  test_modelo.py    Formato y reproducibilidad de web/modelo.json
.github/workflows/
  pruebas.yml       Pruebas en Python 3.11 y 3.13; si pasan, publica web/ en GitHub Pages
```

Licencia MIT ([LICENSE](LICENSE)).
