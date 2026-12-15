import { ACEITE_INICIAL, ENFRIA_CADA, Farolero, MAX_PASOS } from './juego.js';
import { decidir, valores } from './red.js';
import { VistaPlaza, movimientoReducido } from './vista.js';
import { analizar, mapaDeValor, numeroDeNoche, semillaDelDia, textoCompartir } from './analisis.js';
import { RIVALES, jugarNoche } from './rivales.js';
import { Sonido } from './sonido.js';

const CLAVE_MARCA = 'farolero_mejor_marca';
const CLAVE_RIVAL = 'farolero_rival';
const CLAVE_DIARIO = 'farolero_diario';
const NOMBRES_DIR = ['Arriba', 'Derecha', 'Abajo', 'Izquierda'];
const FRASES_ELEGIDA = ['subiste', 'fuiste a la derecha', 'bajaste', 'fuiste a la izquierda'];
const FRASES_MEJOR = ['habría subido', 'habría ido a la derecha', 'habría bajado', 'habría ido a la izquierda'];
const COLORES_FAROL = ['#f4b95c', '#7dd3fc', '#6ee7b7', '#c4b5fd', '#fca5a5'];

const INTERVALO_VELOCIDAD = { 0: 0, 1: 220, 4: 55, 16: 14 };
const DURACION_ANIM = { 0: 135, 1: 150, 4: 45, 16: 0 };
const CADENCIA_PASO_MS = 85;
const RETARDO_REPETIR_MS = 210;
const INTERVALO_REPETIR_MS = 125;
const PAUSA_ENTRE_NOCHES_MS = 4000;

const fmtEntero = new Intl.NumberFormat('es-ES');
const fmtValor = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDecimal = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const dom = {
  escenario: document.getElementById('escenario'),
  etiquetaSemilla: document.getElementById('etiqueta-semilla'),
  btnSonido: document.getElementById('btn-sonido'),
  textoSonido: document.getElementById('texto-sonido'),
  avisoError: document.getElementById('aviso-error'),
  avisoErrorDetalle: document.getElementById('aviso-error-detalle'),
  btnReintentar: document.getElementById('btn-reintentar'),
  estadoAccesible: document.getElementById('estado-accesible'),

  btnsModo: [...document.querySelectorAll('.btn-modo')],
  grupoVelocidad: document.getElementById('grupo-velocidad'),
  btnsVelocidad: [...document.querySelectorAll('.btn-vel')],
  btnNocheHoy: document.getElementById('btn-noche-hoy'),
  btnOtraNoche: document.getElementById('btn-otra-noche'),
  btnReiniciar: document.getElementById('btn-reiniciar'),
  controlesTactiles: document.getElementById('controles-tactiles'),
  btnsDir: [...document.querySelectorAll('.btn-dir')],
  ayudaVer: document.getElementById('ayuda-ver'),
  grupoRival: document.getElementById('grupo-rival'),
  listaRivales: document.getElementById('lista-rivales'),
  pistaRival: document.getElementById('pista-rival'),
  nombreRival: document.getElementById('nombre-rival'),
  franjaIA: document.getElementById('franja-ia'),
  clasificacion: document.getElementById('clasificacion'),
  listaClasificacion: document.getElementById('lista-clasificacion'),
  rachaDiaria: document.getElementById('racha-diaria'),

  panelPrincipal: document.getElementById('panel-principal'),
  etiquetaDueloTu: document.getElementById('etiqueta-duelo-tu'),
  dueloPasosTu: document.getElementById('duelo-pasos-tu'),
  canvasPrincipal: document.getElementById('canvas-principal'),

  portada: document.getElementById('portada'),
  btnPortadaJugar: document.getElementById('btn-portada-jugar'),
  btnPortadaMirar: document.getElementById('btn-portada-mirar'),

  finPartida: document.getElementById('fin-partida'),
  finTitulo: document.getElementById('fin-titulo'),
  finResumen: document.getElementById('fin-resumen'),
  finComparativa: document.getElementById('fin-comparativa'),
  btnFinJugar: document.getElementById('btn-fin-jugar'),
  btnFinRepasar: document.getElementById('btn-fin-repasar'),
  btnFinCompartir: document.getElementById('btn-fin-compartir'),
  btnFinOtra: document.getElementById('btn-fin-otra'),
  finCopiarManual: document.getElementById('fin-copiar-manual'),
  inputCompartir: document.getElementById('input-compartir'),

  panelRed: document.getElementById('panel-red'),
  pasoRed: document.getElementById('paso-red'),
  capRed: document.getElementById('cap-red'),
  canvasRed: document.getElementById('canvas-red'),

  marcadorBloque: document.getElementById('marcador-bloque'),
  tituloPrincipal: document.getElementById('titulo-principal'),
  pasoPrincipal: document.getElementById('paso-principal'),
  fraseCapacidad: document.getElementById('frase-capacidad'),
  valorMarca: document.getElementById('valor-marca-personal'),
  eventoPrincipal: document.getElementById('evento-principal'),
  eventoRed: document.getElementById('evento-red'),

  panelRepaso: document.getElementById('panel-repaso'),
  btnCerrarRepaso: document.getElementById('btn-cerrar-repaso'),
  repasoEstado: document.getElementById('repaso-estado'),
  graficaAceites: document.getElementById('grafica-aceites'),
  listaMomentos: document.getElementById('lista-momentos'),

  selectorEtapa: document.getElementById('selector-etapa'),
  etapaPasos: document.getElementById('etapa-pasos'),
  etapaMedia: document.getElementById('etapa-media'),
  listaQPrincipal: document.getElementById('lista-q-principal'),
  btnMapaCalor: document.getElementById('btn-mapa-calor'),

  subtituloCurva: document.getElementById('subtitulo-curva'),
  graficaCurva: document.getElementById('grafica-curva'),
};

const sonido = new Sonido();

const estado = {
  modelo: null,
  etapaIdx: 0,
  modo: 'ver',
  rival: RIVALES.find((r) => r.id === leer(CLAVE_RIVAL)) || RIVALES[0],
  estrategiaRival: null,
  velocidad: 1,
  velocidadPrevia: 1,
  semilla: 1,
  semillaDesdeUrl: false,
  mejorMarca: leerMejorMarca(),
  portadaVisible: true,
  mostrarMapaCalor: false,
  enRepaso: false,
  analisisActual: null,
  pasoRepaso: -1,
  partidaRepaso: null,
  acciones: [],
  partidaPrincipal: null,
  partidaRed: null,
  vistaPrincipal: new VistaPlaza(dom.canvasPrincipal),
  vistaRed: new VistaPlaza(dom.canvasRed),
  ultimoPasoAuto: 0,
  ultimoPasoHumano: 0,
  bufferAccion: null,
  teclaActiva: null,
  rafId: 0,
  finMostradoPrincipal: false,
  anunciadoFinRed: false,
  cacheRedSemilla: new Map(),
};

function leer(clave) {
  try {
    return window.localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardar(clave, valor) {
  try {
    window.localStorage.setItem(clave, valor);
  } catch {
    // Almacenamiento bloqueado o sin cuota.
  }
}

/** Apunta la mejor marca de la noche de hoy y devuelve cuántos días seguidos lleva jugando. */
function apuntarEnDiario(pasos) {
  let diario = {};
  try {
    diario = JSON.parse(leer(CLAVE_DIARIO)) || {};
  } catch {
    // Dato estropeado: se empieza de cero.
  }
  const hoy = numeroDeNoche();
  diario[hoy] = Math.max(diario[hoy] || 0, pasos);
  guardar(CLAVE_DIARIO, JSON.stringify(diario));
  let racha = 0;
  while (diario[hoy - racha]) racha++;
  return { mejorHoy: diario[hoy], racha };
}

function leerMejorMarca() {
  const n = Number(leer(CLAVE_MARCA));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function guardarMejorMarca(pasos) {
  if (pasos <= estado.mejorMarca) return false;
  estado.mejorMarca = pasos;
  actualizarMarcaEnDom();
  guardar(CLAVE_MARCA, String(pasos));
  return true;
}

function actualizarMarcaEnDom() {
  dom.valorMarca.textContent = estado.mejorMarca > 0
    ? `${fmtEntero.format(estado.mejorMarca)} pasos`
    : '—';
}

function esNocheDeHoy() {
  return estado.semilla === semillaDelDia();
}

function leerSemillaInicial() {
  const params = new URLSearchParams(window.location.search);
  const s = params.get('semilla');
  if (s !== null && /^\d+$/.test(s.trim())) {
    estado.semillaDesdeUrl = true;
    return Number(s.trim()) >>> 0;
  }
  estado.semillaDesdeUrl = false;
  return semillaDelDia();
}

function sincronizarUrlSemilla({ actualizarUrl = false } = {}) {
  if (actualizarUrl) {
    const url = new URL(window.location.href);
    url.searchParams.set('semilla', String(estado.semilla));
    try {
      window.history.replaceState(null, '', url);
    } catch {
      // Ignorar si replaceState no está permitido.
    }
  }
  if (esNocheDeHoy()) {
    dom.etiquetaSemilla.textContent = `La noche de hoy · #${fmtEntero.format(numeroDeNoche())}`;
  } else {
    dom.etiquetaSemilla.textContent = `Noche #${estado.semilla}`;
  }
  dom.btnNocheHoy.classList.toggle('es-hoy', esNocheDeHoy());
  dom.btnNocheHoy.setAttribute('aria-pressed', String(esNocheDeHoy()));
}

function urlCompartir() {
  const url = new URL(window.location.href);
  url.searchParams.set('semilla', String(estado.semilla));
  return url.toString();
}

function anunciar(texto) {
  if (!texto) return;
  dom.estadoAccesible.textContent = texto;
}

function actualizarBotonSonido() {
  const activo = sonido.activo;
  dom.btnSonido.setAttribute('aria-pressed', String(activo));
  dom.textoSonido.textContent = activo ? 'Sonido encendido' : 'Sonido apagado';
}

function alternarSonido() {
  const activo = sonido.alternar();
  actualizarBotonSonido();
  anunciar(activo ? 'Sonido encendido.' : 'Sonido apagado.');
}

function etapaActual() {
  if (!estado.modelo || !estado.modelo.etapas.length) return null;
  return estado.modelo.etapas[estado.etapaIdx] || null;
}

function etapaReferencia() {
  if (!estado.modelo || !estado.modelo.etapas.length) return null;
  return estado.modelo.etapas[estado.modelo.etapas.length - 1];
}

/** Movimiento que hace el rival elegido; la red usa la etapa de entrenamiento seleccionada. */
function accionRival(partida) {
  return estado.estrategiaRival ? estado.estrategiaRival(partida) : evaluarRed(partida).accion;
}

/** Lo que aguanta cada rival esta misma noche, contigo en medio, de menos a más. */
function clasificar(pasos) {
  const filas = RIVALES
    .map((r) => ({
      nombre: r.nombre,
      pasos: r.crear ? jugarNoche(estado.semilla, r.crear(estado.semilla)) : simularRedEnSemilla(estado.semilla),
    }))
    .filter((f) => f.pasos !== null);
  // Empatar con un rival cuenta como alcanzarlo
  return [...filas, { nombre: 'Tú', pasos, tu: true }].sort((a, b) => b.pasos - a.pasos || (a.tu ? -1 : b.tu ? 1 : 0));
}

function mostrarClasificacion(filas) {
  const maximo = Math.max(...filas.map((f) => f.pasos));
  dom.listaClasificacion.replaceChildren(...filas.map((f) => {
    const li = document.createElement('li');
    li.classList.toggle('tu', Boolean(f.tu));
    const nombre = document.createElement('span');
    nombre.textContent = f.nombre;
    const barra = document.createElement('span');
    barra.className = 'clasificacion-barra';
    barra.style.setProperty('--parte', f.pasos / maximo);
    const cifra = document.createElement('strong');
    cifra.textContent = fmtEntero.format(f.pasos);
    li.append(nombre, barra, cifra);
    return li;
  }));
  dom.clasificacion.hidden = false;
}

function fraseClasificacion(filas) {
  const puesto = filas.findIndex((f) => f.tu);
  if (puesto === 0) return 'Nadie ha aguantado tanto como tú esta noche.';
  const siguiente = filas[puesto - 1];
  const faltan = siguiente.pasos - filas[puesto].pasos;
  return `${siguiente.nombre} aguantó ${fmtEntero.format(siguiente.pasos)}: te ${faltan === 1 ? 'ha faltado 1 paso' : `han faltado ${fmtEntero.format(faltan)} pasos`}.`;
}

function simularRedEnSemilla(semilla, etapa = etapaReferencia()) {
  if (!etapa) return null;
  const clave = `${semilla}:${estado.modelo.etapas.indexOf(etapa)}`;
  if (estado.cacheRedSemilla.has(clave)) {
    return estado.cacheRedSemilla.get(clave);
  }
  const sim = new Farolero(semilla);
  while (!sim.fin) {
    sim.avanzar(decidir(etapa.capas, sim.observar()));
  }
  estado.cacheRedSemilla.set(clave, sim.paso);
  return sim.paso;
}

function evaluarRed(partida) {
  const etapa = etapaActual();
  if (!etapa || !partida) return { q: null, accion: 0 };
  const q = valores(etapa.capas, partida.observar());
  const accion = q.indexOf(Math.max(...q));
  return { q, accion };
}

function renderizarValoresQ(q, elegido) {
  const items = [...dom.listaQPrincipal.querySelectorAll('li')];
  if (!q || q.length !== 4) {
    for (const li of items) {
      li.classList.remove('elegida');
      li.querySelector('.q-barra').style.width = '0%';
      li.querySelector('.q-num').textContent = '—';
    }
    return;
  }

  const min = Math.min(...q);
  const max = Math.max(...q);
  const rango = Math.max(max - min, 1e-4);

  items.forEach((li, idx) => {
    const val = q[idx];
    const esElegida = idx === elegido;
    li.classList.toggle('elegida', esElegida);
    const pct = 15 + ((val - min) / rango) * 85;
    li.querySelector('.q-barra').style.width = `${pct.toFixed(1)}%`;
    li.querySelector('.q-num').textContent = fmtValor.format(val);
    li.setAttribute('aria-label', `${NOMBRES_DIR[idx]}: ${fmtValor.format(val)}${esElegida ? ' (elegido)' : ''}`);
  });
}

function actualizarMapaCalor() {
  const etapa = etapaActual();
  const otroRival = estado.modo === 'contra' && estado.rival.id !== 'red' && !estado.enRepaso;
  if (!estado.mostrarMapaCalor || !etapa || otroRival) {
    estado.vistaPrincipal.mostrarValores?.(null);
    estado.vistaRed.mostrarValores?.(null);
    return;
  }

  if (estado.enRepaso && estado.partidaRepaso) {
    estado.vistaPrincipal.mostrarValores?.(mapaDeValor(etapa.capas, estado.partidaRepaso));
    estado.vistaRed.mostrarValores?.(null);
    return;
  }

  if (estado.modo === 'contra' && estado.partidaRed) {
    estado.vistaPrincipal.mostrarValores?.(null);
    estado.vistaRed.mostrarValores?.(mapaDeValor(etapa.capas, estado.partidaRed));
    return;
  }

  if (estado.partidaPrincipal) {
    estado.vistaPrincipal.mostrarValores?.(mapaDeValor(etapa.capas, estado.partidaPrincipal));
    estado.vistaRed.mostrarValores?.(null);
  }
}

function actualizarFranjaIA() {
  const etapa = etapaActual();
  if (!etapa) {
    renderizarValoresQ(null, -1);
    return;
  }
  const objetivo = estado.enRepaso
    ? estado.partidaRepaso
    : estado.modo === 'contra'
      ? estado.partidaRed
      : estado.partidaPrincipal;
  if (!objetivo) {
    renderizarValoresQ(null, -1);
    return;
  }
  const { q, accion } = evaluarRed(objetivo);
  renderizarValoresQ(q, accion);
  actualizarMapaCalor();
}

const minuscula = (texto) => texto.charAt(0).toLowerCase() + texto.slice(1);
const mayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

function describirEvento(partida, info, sujeto = '') {
  const prefijo = sujeto ? `${sujeto}: ` : '';
  if (partida.fin) {
    const apagado = partida.faroles.findIndex((f) => f.aceite <= 0);
    if (apagado >= 0) {
      return mayuscula(`${prefijo}se apagó el farol ${apagado + 1} en el paso ${fmtEntero.format(partida.paso)}.`);
    }
    return `${prefijo}amanecer alcanzado (${fmtEntero.format(partida.paso)} pasos).`;
  }
  const partes = [];
  if (info.rellenado >= 0) {
    partes.push(`farol ${info.rellenado + 1} rellenado a ${partida.faroles[info.rellenado].aceite}`);
  }
  if (info.racha >= 0) {
    partes.push(`racha de viento en el farol ${info.racha + 1}`);
  }
  if (partes.length === 0) {
    return '';
  }
  return mayuscula(prefijo + partes.join('; ') + '.');
}

function actualizarHud() {
  const p = estado.partidaPrincipal;
  if (p) {
    dom.pasoPrincipal.textContent = fmtEntero.format(p.paso);
    dom.dueloPasosTu.textContent = `${fmtEntero.format(p.paso)} pasos`;
    dom.fraseCapacidad.textContent = p.capacidad < ACEITE_INICIAL
      ? `Los faroles ya solo admiten ${p.capacidad}`
      : `Los faroles admiten ${p.capacidad}`;
    dom.fraseCapacidad.classList.toggle('critica', p.capacidad <= 16);
  }

  const r = estado.partidaRed;
  if (r && estado.modo === 'contra') {
    dom.pasoRed.textContent = fmtEntero.format(r.paso);
    dom.capRed.textContent = String(r.capacidad);
  }
}

function actualizarVisibilidadVelocidad() {
  const viendoRed = estado.modo === 'ver'
    || (estado.modo === 'contra' && Boolean(estado.partidaPrincipal?.fin) && !estado.partidaRed?.fin);
  dom.grupoVelocidad.hidden = !viendoRed;
  dom.ayudaVer.hidden = estado.modo !== 'ver';
}

function actualizarControles() {
  dom.btnsModo.forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.modo === estado.modo));
  });
  dom.btnsVelocidad.forEach((b) => {
    b.setAttribute('aria-pressed', String(Number(b.dataset.velocidad) === estado.velocidad));
  });
  actualizarVisibilidadVelocidad();
}

function aplicarLayoutModo() {
  const modo = estado.modo;
  dom.escenario.dataset.modo = modo;

  dom.panelRed.hidden = modo !== 'contra';
  dom.etiquetaDueloTu.hidden = modo !== 'contra';
  dom.controlesTactiles.hidden = modo === 'ver';
  dom.eventoRed.hidden = modo !== 'contra';
  dom.grupoRival.hidden = modo !== 'contra';
  dom.franjaIA.hidden = modo === 'contra' && estado.rival.id !== 'red';
  actualizarRivales();

  if (modo === 'ver') {
    dom.tituloPrincipal.textContent = 'La red';
    estado.vistaPrincipal.esHumano = false;
  } else if (modo === 'jugar') {
    dom.tituloPrincipal.textContent = 'Tú';
    estado.vistaPrincipal.esHumano = true;
  } else {
    dom.tituloPrincipal.textContent = 'Tú';
    estado.vistaPrincipal.esHumano = true;
    estado.vistaRed.esHumano = false;
  }

  actualizarControles();
  requestAnimationFrame(() => {
    estado.vistaPrincipal.ajustarTamano();
    estado.vistaPrincipal.dibujar();
    if (modo === 'contra') {
      estado.vistaRed.ajustarTamano();
      estado.vistaRed.dibujar();
    }
  });
}

function actualizarRivales() {
  for (const b of dom.listaRivales.children) b.setAttribute('aria-pressed', String(b.dataset.rival === estado.rival.id));
  dom.pistaRival.textContent = estado.rival.pista;
  dom.nombreRival.textContent = estado.rival.nombre;
}

function elegirRival(rival) {
  estado.rival = rival;
  guardar(CLAVE_RIVAL, rival.id);
  aplicarLayoutModo();
  reiniciarPartida({ mensajeAnuncio: `Rival: ${rival.nombre}.` });
}

function ocultarFinYRepaso() {
  dom.clasificacion.hidden = true;
  estado.enRepaso = false;
  estado.analisisActual = null;
  estado.pasoRepaso = -1;
  estado.partidaRepaso = null;
  dom.finPartida.hidden = true;
  dom.finCopiarManual.hidden = true;
  dom.panelRepaso.hidden = true;
  dom.marcadorBloque.hidden = false;
}

function actualizarControlesDireccion() {
  const deshabilitado = !estado.partidaPrincipal || estado.partidaPrincipal.fin || estado.enRepaso;
  dom.btnsDir.forEach((b) => {
    b.disabled = deshabilitado;
  });
}

function reiniciarPartida({ mensajeAnuncio = '' } = {}) {
  ocultarFinYRepaso();
  sonido.silenciar();
  estado.acciones = [];
  estado.bufferAccion = null;
  estado.teclaActiva = null;
  estado.finMostradoPrincipal = false;
  estado.anunciadoFinRed = false;
  estado.ultimoPasoAuto = performance.now();

  estado.partidaPrincipal = new Farolero(estado.semilla);
  estado.vistaPrincipal.reiniciar(estado.partidaPrincipal);

  if (estado.modo === 'contra') {
    estado.partidaRed = new Farolero(estado.semilla);
    estado.vistaRed.reiniciar(estado.partidaRed);
    dom.eventoPrincipal.textContent = 'Tu turno: mueve un paso.';
    estado.estrategiaRival = estado.rival.crear?.(estado.semilla) ?? null;
    dom.eventoRed.textContent = '';
  } else if (estado.modo === 'ver') {
    estado.partidaRed = null;
    dom.eventoPrincipal.textContent = estado.modelo
      ? 'La red recorre la plaza.'
      : 'Esperando a que cargue modelo.json.';
  } else {
    estado.partidaRed = null;
    dom.eventoPrincipal.textContent = 'Usa flechas, WASD o desliza sobre la plaza.';
  }

  actualizarVisibilidadVelocidad();
  actualizarControlesDireccion();
  actualizarHud();
  actualizarFranjaIA();
  estado.vistaPrincipal.dibujar();
  if (estado.modo === 'contra') {
    estado.vistaRed.dibujar();
  }
  anunciar(mensajeAnuncio);
}

function mostrarFinPartida() {
  const p = estado.partidaPrincipal;
  if (!p || !p.fin || estado.modo === 'ver') return;

  const esNuevoRecord = guardarMejorMarca(p.paso);
  const apagado = p.faroles.findIndex((f) => f.aceite <= 0);
  if (apagado >= 0) {
    dom.finPartida.dataset.posicion = p.faroles[apagado].y <= 3 ? 'abajo' : 'arriba';
    dom.finTitulo.textContent = `Se apagó el farol ${apagado + 1}`;
  } else {
    dom.finPartida.dataset.posicion = 'abajo';
    dom.finTitulo.textContent = 'La noche no pudo contigo';
  }

  const textoMarca = esNuevoRecord
    ? 'Nueva mejor marca'
    : `Mejor marca: ${fmtEntero.format(estado.mejorMarca)}`;
  dom.finResumen.textContent = `${fmtEntero.format(p.paso)} pasos · ${textoMarca}`;

  dom.finComparativa.hidden = false;
  const r = estado.partidaRed;
  if (estado.modo === 'contra' && !r.fin) {
    dom.finComparativa.textContent = `${estado.rival.nombre} sigue en pie…`;
  } else {
    const filas = clasificar(p.paso);
    mostrarClasificacion(filas);
    if (estado.modo === 'contra') {
      const ventaja = p.paso - r.paso;
      dom.finComparativa.textContent = ventaja > 0
        ? `Has ganado a ${minuscula(estado.rival.nombre)} por ${fmtEntero.format(ventaja)}.`
        : ventaja === 0 ? `Empate con ${minuscula(estado.rival.nombre)}.`
          : `Gana ${minuscula(estado.rival.nombre)}, con ${fmtEntero.format(r.paso)}.`;
    } else {
      dom.finComparativa.textContent = fraseClasificacion(filas);
    }
  }

  dom.rachaDiaria.hidden = !esNocheDeHoy();
  if (esNocheDeHoy()) {
    const { mejorHoy, racha } = apuntarEnDiario(p.paso);
    dom.rachaDiaria.textContent = `Tu mejor marca de hoy: ${fmtEntero.format(mejorHoy)}${racha > 1 ? `. Llevas ${racha} noches seguidas` : ''}.`;
  }

  const puedeRepasar = Boolean(etapaActual() && estado.acciones.length > 0);
  dom.btnFinRepasar.hidden = !puedeRepasar;
  dom.btnFinCompartir.hidden = !esNocheDeHoy();
  dom.btnFinCompartir.textContent = 'Copiar resultado';
  dom.finCopiarManual.hidden = true;
  dom.finPartida.hidden = false;
}

function gestionarFinDePartida() {
  const p = estado.partidaPrincipal;
  if (!p) return;

  if (estado.modo === 'ver') {
    if (p.fin && !estado.finMostradoPrincipal) {
      estado.finMostradoPrincipal = true;
      sonido.fin(p);
      anunciar(describirEvento(p, {}, 'La red'));
    }
    return;
  }

  if (estado.modo === 'jugar') {
    if (p.fin && !estado.finMostradoPrincipal) {
      estado.finMostradoPrincipal = true;
      sonido.fin(p);
      mostrarFinPartida();
      anunciar(describirEvento(p, {}, 'Fin de partida'));
    }
    return;
  }

  // Modo duelo
  const r = estado.partidaRed;
  if (p.fin && !estado.finMostradoPrincipal) {
    estado.finMostradoPrincipal = true;
    sonido.fin(p);
    if (!r.fin && estado.velocidad === 0) {
      estado.velocidad = 1;
      actualizarControles();
    }
    estado.ultimoPasoAuto = performance.now();
    actualizarVisibilidadVelocidad();
    mostrarFinPartida();
    anunciar(r.fin
      ? `Fin: tú ${fmtEntero.format(p.paso)} pasos, ${minuscula(estado.rival.nombre)} ${fmtEntero.format(r.paso)}.`
      : `Perdiste en el paso ${fmtEntero.format(p.paso)}. ${estado.rival.nombre} sigue hasta acabar.`);
  }

  if (r.fin && !estado.anunciadoFinRed) {
    estado.anunciadoFinRed = true;
    actualizarVisibilidadVelocidad();
    if (p.fin && !estado.enRepaso) {
      mostrarFinPartida();
      anunciar(`${estado.rival.nombre} terminó en el paso ${fmtEntero.format(r.paso)}.`);
    } else if (!p.fin) {
      anunciar(`${estado.rival.nombre} terminó en el paso ${fmtEntero.format(r.paso)}. Tú sigues en pie.`);
    }
  }
}

function crearElSvg(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function dibujarGraficaAceites(analisis, pasoMarcado = -1) {
  const svg = dom.graficaAceites;
  const W = 340;
  const H = 108;
  const pad = { top: 8, right: 8, bottom: 18, left: 24 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const aceites = analisis.aceites || [];
  const totalPasos = Math.max(1, aceites.length);
  const sx = (paso) => pad.left + (paso / totalPasos) * plotW;
  const sy = (val) => pad.top + plotH - (Math.max(0, Math.min(ACEITE_INICIAL, val)) / ACEITE_INICIAL) * plotH;

  const hijos = [];

  for (const yVal of [0, 20, 40]) {
    const py = sy(yVal);
    hijos.push(crearElSvg('line', {
      x1: pad.left, y1: py, x2: W - pad.right, y2: py,
      stroke: 'rgba(148,173,214,0.12)', 'stroke-width': 1,
    }));
    const t = crearElSvg('text', {
      x: pad.left - 4, y: py + 3,
      fill: '#6c7d9c', 'font-size': 9, 'text-anchor': 'end',
    });
    t.textContent = String(yVal);
    hijos.push(t);
  }

  // Línea de capacidad decreciente
  const ptsCap = [];
  for (let paso = 0; paso <= totalPasos; paso += Math.max(1, Math.floor(totalPasos / 24))) {
    const cap = Math.max(ACEITE_INICIAL - Math.floor(paso / ENFRIA_CADA), 1);
    ptsCap.push(`${sx(paso).toFixed(1)},${sy(cap).toFixed(1)}`);
  }
  const capFinal = Math.max(ACEITE_INICIAL - Math.floor(totalPasos / ENFRIA_CADA), 1);
  ptsCap.push(`${sx(totalPasos).toFixed(1)},${sy(capFinal).toFixed(1)}`);
  hijos.push(crearElSvg('polyline', {
    fill: 'none', stroke: 'rgba(148,173,214,0.3)', 'stroke-width': 1,
    'stroke-dasharray': '3 3', points: ptsCap.join(' '),
  }));

  // Cinco series de aceite (del paso 0 inicial = 40 hasta el final)
  for (let f = 0; f < 5; f++) {
    const pts = [`${sx(0).toFixed(1)},${sy(ACEITE_INICIAL).toFixed(1)}`];
    for (let i = 0; i < aceites.length; i++) {
      pts.push(`${sx(i + 1).toFixed(1)},${sy(aceites[i][f]).toFixed(1)}`);
    }
    const esApagado = f === analisis.apagado;
    hijos.push(crearElSvg('polyline', {
      fill: 'none',
      stroke: esApagado ? '#ef6b5b' : COLORES_FAROL[f],
      'stroke-width': esApagado ? 1.8 : 1.15,
      opacity: esApagado ? 1 : 0.72,
      points: pts.join(' '),
    }));
  }

  if (pasoMarcado >= 0) {
    const px = sx(pasoMarcado);
    hijos.push(crearElSvg('line', {
      x1: px, y1: pad.top, x2: px, y2: pad.top + plotH,
      stroke: '#ffe0a3', 'stroke-width': 1.4,
    }));
  }

  const labelFin = crearElSvg('text', {
    x: W - pad.right, y: H - 4,
    fill: '#6c7d9c', 'font-size': 9, 'text-anchor': 'end',
  });
  labelFin.textContent = `Paso ${fmtEntero.format(totalPasos)}`;
  hijos.push(labelFin);

  svg.replaceChildren(...hijos);
}

function mostrarPosicionRepaso(momento, botonEl) {
  if (!momento) return;
  const p = new Farolero(estado.semilla);
  const limite = Math.max(0, momento.paso - 1);
  for (let i = 0; i < limite && i < estado.acciones.length; i++) {
    p.avanzar(estado.acciones[i]);
  }
  estado.pasoRepaso = limite;
  estado.partidaRepaso = p;
  estado.vistaPrincipal.reiniciar(p);
  actualizarFranjaIA();
  estado.vistaPrincipal.dibujar();
  dibujarGraficaAceites(estado.analisisActual, limite);

  dom.repasoEstado.textContent = `Posición antes del paso ${fmtEntero.format(momento.paso)} (la plaza muestra tu decisión).`;
  for (const btn of dom.listaMomentos.querySelectorAll('.btn-momento')) {
    btn.setAttribute('aria-pressed', String(btn === botonEl));
  }
}

function abrirRepaso() {
  const etapa = etapaActual();
  if (!etapa || estado.acciones.length === 0) return;

  const res = analizar(etapa.capas, estado.semilla, estado.acciones);
  estado.analisisActual = res;
  estado.enRepaso = true;

  dom.finPartida.hidden = true;
  dom.marcadorBloque.hidden = true;
  dom.panelRepaso.hidden = false;
  actualizarControlesDireccion();

  const momentos = res.momentos || [];
  if (momentos.length === 0) {
    dom.repasoEstado.textContent = 'Jugaste igual que la red en toda la ronda.';
    dom.listaMomentos.replaceChildren();
    dibujarGraficaAceites(res, -1);
    return;
  }

  const botones = momentos.map((m) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-momento';
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = `Paso ${fmtEntero.format(m.paso)}: ${FRASES_ELEGIDA[m.elegida]}; la red ${FRASES_MEJOR[m.mejor]}`;
    btn.addEventListener('click', () => mostrarPosicionRepaso(m, btn));
    return btn;
  });

  dom.listaMomentos.replaceChildren(...botones);
  mostrarPosicionRepaso(momentos[0], botones[0]);
}

function cerrarRepaso() {
  estado.enRepaso = false;
  estado.partidaRepaso = null;
  estado.pasoRepaso = -1;
  dom.panelRepaso.hidden = true;
  dom.marcadorBloque.hidden = false;
  if (estado.partidaPrincipal) {
    estado.vistaPrincipal.reiniciar(estado.partidaPrincipal);
    actualizarFranjaIA();
    estado.vistaPrincipal.dibujar();
    if (estado.partidaPrincipal.fin) {
      dom.finPartida.hidden = false;
    }
  }
  actualizarControlesDireccion();
}

async function copiarResultadoHoy() {
  const p = estado.partidaPrincipal;
  if (!p || !p.fin) return;
  const pasosRed = simularRedEnSemilla(estado.semilla) ?? 0;

  const texto = textoCompartir({
    numero: numeroDeNoche(),
    semilla: estado.semilla,
    pasos: p.paso,
    pasosRed,
    url: urlCompartir(),
  });

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(texto);
      dom.btnFinCompartir.textContent = 'Resultado copiado';
      dom.finCopiarManual.hidden = true;
      anunciar('Resultado copiado al portapapeles.');
      return;
    } catch {
      // Sin permiso o contexto inseguro: mostrar alternativa manual.
    }
  }

  dom.finCopiarManual.hidden = false;
  dom.inputCompartir.value = texto;
  dom.inputCompartir.setAttribute('value', texto);
  dom.inputCompartir.focus();
  dom.inputCompartir.select();
  anunciar('Copia el resultado desde el cuadro de texto.');
}

/** La red necesita modelo.json; los demás rivales, no. */
function puedeMover() {
  return Boolean(estado.modelo || (estado.modo === 'contra' && estado.estrategiaRival));
}

function avanzarPasoRed(partida, vista, eventoEl, ahora, conAudio = true) {
  if (!partida || partida.fin || !puedeMover()) return;
  const accion = estado.modo === 'contra' ? accionRival(partida) : evaluarRed(partida).accion;
  const info = partida.avanzar(accion);
  const duracion = DURACION_ANIM[estado.velocidad] ?? 135;
  vista.registrarPaso(partida, info, duracion, ahora);
  if (conAudio) sonido.paso(partida, info);
  eventoEl.textContent = describirEvento(partida, info);
}

function ejecutarMovimientoHumano(accion, ahora = performance.now()) {
  if ((estado.modo !== 'jugar' && estado.modo !== 'contra') || estado.portadaVisible || estado.enRepaso) return;
  const p = estado.partidaPrincipal;
  if (!p || p.fin) return;

  estado.ultimoPasoHumano = ahora;
  const yaCriticos = p.faroles.map((f) => f.aceite > 0 && f.aceite <= 6);
  estado.acciones.push(accion);
  const info = p.avanzar(accion);
  estado.vistaPrincipal.registrarPaso(p, info, 110, ahora);
  sonido.paso(p, info);
  dom.eventoPrincipal.textContent = describirEvento(p, info);

  if (!p.fin && !movimientoReducido() && typeof navigator.vibrate === 'function') {
    const nuevoCritico = p.faroles.some((f, i) => f.aceite > 0 && f.aceite <= 6 && !yaCriticos[i]);
    if (nuevoCritico) navigator.vibrate(25);
  }

  if (!p.fin && p.paso > estado.mejorMarca) {
    guardarMejorMarca(p.paso);
  }

  if (estado.modo === 'contra' && estado.partidaRed && !estado.partidaRed.fin) {
    avanzarPasoRed(estado.partidaRed, estado.vistaRed, dom.eventoRed, ahora, false);
  }

  actualizarControlesDireccion();
  actualizarHud();
  actualizarFranjaIA();
  gestionarFinDePartida();
}

function bucle(ahora) {
  estado.rafId = requestAnimationFrame(bucle);

  if (estado.bufferAccion !== null) {
    const cadencia = movimientoReducido() ? 0 : CADENCIA_PASO_MS;
    if (ahora - estado.ultimoPasoHumano >= cadencia) {
      const acc = estado.bufferAccion;
      estado.bufferAccion = null;
      ejecutarMovimientoHumano(acc, ahora);
    }
  } else if (
    estado.teclaActiva &&
    !estado.portadaVisible &&
    !estado.enRepaso &&
    (estado.modo === 'jugar' || estado.modo === 'contra') &&
    estado.partidaPrincipal &&
    !estado.partidaPrincipal.fin
  ) {
    if (
      ahora - estado.teclaActiva.inicio >= RETARDO_REPETIR_MS &&
      ahora - estado.ultimoPasoHumano >= INTERVALO_REPETIR_MS
    ) {
      ejecutarMovimientoHumano(estado.teclaActiva.accion, ahora);
    }
  }

  const intervalo = INTERVALO_VELOCIDAD[estado.velocidad] || 0;
  const debeAvanzarAuto =
    puedeMover() &&
    intervalo > 0 &&
    !estado.enRepaso &&
    ((estado.modo === 'ver' && estado.partidaPrincipal && !estado.partidaPrincipal.fin) ||
      (estado.modo === 'contra' && estado.partidaPrincipal?.fin && estado.partidaRed && !estado.partidaRed.fin));

  if (debeAvanzarAuto && ahora - estado.ultimoPasoAuto >= intervalo) {
    const pasosPendientes = Math.min(4, Math.floor((ahora - estado.ultimoPasoAuto) / intervalo));
    estado.ultimoPasoAuto += pasosPendientes * intervalo;
    for (let k = 0; k < pasosPendientes; k++) {
      if (estado.modo === 'ver') {
        if (estado.partidaPrincipal.fin) break;
        avanzarPasoRed(estado.partidaPrincipal, estado.vistaPrincipal, dom.eventoPrincipal, ahora, k === 0);
      } else {
        if (estado.partidaRed.fin) break;
        avanzarPasoRed(estado.partidaRed, estado.vistaRed, dom.eventoRed, ahora, k === 0);
      }
    }
    actualizarHud();
    actualizarFranjaIA();
    gestionarFinDePartida();
  }

  // Mirando a la red, al acabar una noche empieza otra
  if (estado.modo === 'ver' && estado.partidaPrincipal?.fin && estado.velocidad > 0
    && ahora - estado.ultimoPasoAuto > PAUSA_ENTRE_NOCHES_MS) {
    if (estado.portadaVisible) reiniciarPartida();
    else otraNoche();
  }

  estado.vistaPrincipal.dibujar(ahora);
  if (estado.modo === 'contra') {
    estado.vistaRed.dibujar(ahora);
  }
}

function cerrarPortada() {
  if (!estado.portadaVisible) return;
  estado.portadaVisible = false;
  dom.portada.hidden = true;
}

function cambiarModo(nuevoModo) {
  if (!['ver', 'jugar', 'contra'].includes(nuevoModo)) return;
  const cambio = nuevoModo !== estado.modo;
  estado.modo = nuevoModo;
  aplicarLayoutModo();
  if (cambio) {
    const nombres = { ver: 'Mirar a la red', jugar: 'Jugar', contra: 'Duelo' };
    reiniciarPartida({ mensajeAnuncio: `Modo: ${nombres[nuevoModo]}.` });
  }
}

function elegirNoche(nuevaSemilla, mensaje) {
  estado.semilla = nuevaSemilla >>> 0;
  sincronizarUrlSemilla({ actualizarUrl: true });
  reiniciarPartida({ mensajeAnuncio: mensaje });
}

function otraNoche() {
  let s = Math.floor(Math.random() * 1_000_000);
  if (s === estado.semilla) s = (s + 1) % 1_000_000;
  elegirNoche(s, `Nueva noche #${s}.`);
}

function irANocheDeHoy() {
  elegirNoche(semillaDelDia(), `La noche de hoy (#${numeroDeNoche()}).`);
}

function actualizarInfoEtapa() {
  const etapa = etapaActual();
  if (!etapa || !estado.modelo) return;
  dom.etapaPasos.textContent = etapa.pasos === 0 ? 'sin entrenar' : `${formatoEjePasos(etapa.pasos)} de jugadas`;
  dom.etapaMedia.textContent = fmtDecimal.format(etapa.media);
  dibujarCurva();
}

function formatoEjePasos(pasos) {
  if (pasos === 0) return '0';
  if (pasos >= 1_000_000) {
    const m = pasos / 1_000_000;
    return `${Number.isInteger(m) ? m : fmtDecimal.format(m)} M`;
  }
  if (pasos >= 1_000) return `${Math.round(pasos / 1_000)} k`;
  return String(pasos);
}

function dibujarCurva() {
  const m = estado.modelo;
  if (!m) return;

  dom.subtituloCurva.textContent = `Media de pasos aguantados en 500 partidas de validación. Las referencias y el punto marcado, en ${fmtEntero.format(m.partidas_de_prueba)} de prueba.`;

  const r = m.rivales || {};
  const svg = dom.graficaCurva;
  const W = 640;
  const H = 275;
  const pad = { top: 24, right: 24, bottom: 48, left: 58 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const curva = m.curva || [];
  const etapas = m.etapas || [];
  const maxX = Math.max(1, ...curva.map((p) => p[0]), ...etapas.map((e) => e.pasos));
  const brutoMaxY = Math.max(
    100,
    ...curva.map((p) => p[1]),
    ...etapas.map((e) => e.media),
    r.azar ?? 0,
    r.mas_bajo ?? 0,
    r.planificador ?? 0,
  );
  const pasoEjeY = brutoMaxY <= 350 ? 50 : brutoMaxY <= 600 ? 100 : 200;
  const maxY = Math.min(MAX_PASOS, Math.ceil((brutoMaxY * 1.12) / pasoEjeY) * pasoEjeY);

  const sx = (x) => pad.left + (x / maxX) * plotW;
  const sy = (y) => pad.top + plotH - (Math.min(y, maxY) / maxY) * plotH;

  const hijos = [];
  const desc = crearElSvg('desc', { id: 'desc-curva' });
  desc.textContent = `Curva de aprendizaje de 0 a ${fmtEntero.format(maxX)} pasos frente a azar (${r.azar}), al farol más bajo (${r.mas_bajo}) y planificador (${r.planificador}).`;
  hijos.push(desc);

  for (let y = 0; y <= maxY; y += pasoEjeY) {
    const py = sy(y);
    hijos.push(crearElSvg('line', {
      x1: pad.left, y1: py, x2: W - pad.right, y2: py,
      stroke: y === 0 ? 'rgba(148,173,214,0.32)' : 'rgba(148,173,214,0.1)',
      'stroke-width': 1,
    }));
    const txt = crearElSvg('text', {
      x: pad.left - 8, y: py + 4,
      fill: '#7f90ae', 'font-size': 12.5, 'text-anchor': 'end',
    });
    txt.textContent = fmtEntero.format(y);
    hijos.push(txt);
  }

  const numTicksX = 4;
  for (let i = 0; i <= numTicksX; i++) {
    const valX = Math.round((maxX * i) / numTicksX);
    const px = sx(valX);
    hijos.push(crearElSvg('line', {
      x1: px, y1: pad.top, x2: px, y2: pad.top + plotH,
      stroke: i === 0 ? 'rgba(148,173,214,0.32)' : 'rgba(148,173,214,0.07)',
      'stroke-width': 1,
    }));
    const txt = crearElSvg('text', {
      x: px, y: pad.top + plotH + 18,
      fill: '#7f90ae', 'font-size': 12.5,
      'text-anchor': i === 0 ? 'start' : i === numTicksX ? 'end' : 'middle',
    });
    txt.textContent = formatoEjePasos(valX);
    hijos.push(txt);
  }

  // Títulos de los ejes
  const ejeX = crearElSvg('text', {
    x: pad.left + plotW / 2, y: H - 6,
    fill: '#b5c2d9', 'font-size': 14.5, 'text-anchor': 'middle',
  });
  ejeX.textContent = 'Pasos de entrenamiento';
  hijos.push(ejeX);

  const ejeY = crearElSvg('text', {
    x: 16, y: pad.top + plotH / 2,
    fill: '#b5c2d9', 'font-size': 14.5, 'text-anchor': 'middle',
    transform: `rotate(-90 16 ${pad.top + plotH / 2})`,
  });
  ejeY.textContent = 'Media (pasos)';
  hijos.push(ejeY);

  // Líneas de referencia rotuladas directamente
  const lineasRivales = [
    { nombre: 'Planificador', valor: r.planificador, color: '#7dd3fc', dash: '7 4' },
    { nombre: 'Al farol más bajo', valor: r.mas_bajo, color: '#6ee7b7', dash: '4 4' },
    { nombre: 'Al azar', valor: r.azar, color: '#94a3b8', dash: '2 4' },
  ].filter((lr) => typeof lr.valor === 'number');

  for (const lr of lineasRivales) {
    const py = sy(lr.valor);
    lr.py = py;
    hijos.push(crearElSvg('line', {
      x1: pad.left, y1: py, x2: W - pad.right, y2: py,
      stroke: lr.color, 'stroke-width': 1.4, 'stroke-dasharray': lr.dash, opacity: 0.78,
    }));
  }

  // Curva principal (ámbar para la red entrenada)
  if (curva.length > 0) {
    const pts = curva.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(' ');
    hijos.push(crearElSvg('polyline', {
      fill: 'none', stroke: '#f4b95c', 'stroke-width': 2.5,
      'stroke-linejoin': 'round', 'stroke-linecap': 'round', points: pts,
    }));
    for (const [x, y] of curva) {
      hijos.push(crearElSvg('circle', {
        cx: sx(x), cy: sy(y), r: 3.1, fill: '#f4b95c',
      }));
    }
  }

  // Rótulos directos sobre las líneas de referencia con separación vertical mínima
  lineasRivales.sort((a, b) => a.py - b.py);
  let ultimoY = pad.top + 8;
  for (const lr of lineasRivales) {
    const yTexto = Math.max(ultimoY, Math.min(pad.top + plotH - 5, lr.valor === r.mas_bajo ? lr.py + 14 : lr.py - 4));
    ultimoY = yTexto + 14;
    const textoStr = `${lr.nombre} · ${fmtDecimal.format(lr.valor)}`;
    const anchoAprox = textoStr.length * 6.4 + 8;
    hijos.push(crearElSvg('rect', {
      x: W - pad.right - anchoAprox - 2,
      y: yTexto - 10,
      width: anchoAprox,
      height: 13,
      rx: 2,
      fill: '#060a14',
      opacity: 0.82,
    }));
    const lbl = crearElSvg('text', {
      x: W - pad.right - 4,
      y: yTexto,
      fill: lr.color,
      'font-size': 11.5,
      'text-anchor': 'end',
    });
    lbl.textContent = textoStr;
    hijos.push(lbl);
  }

  // Etapa seleccionada
  const etapa = etapaActual();
  if (etapa) {
    const ex = sx(etapa.pasos);
    const ey = sy(etapa.media);
    hijos.push(crearElSvg('line', {
      x1: ex, y1: pad.top, x2: ex, y2: pad.top + plotH,
      stroke: 'rgba(255, 224, 163, 0.3)', 'stroke-width': 1.2, 'stroke-dasharray': '3 3',
    }));
    hijos.push(crearElSvg('circle', {
      cx: ex, cy: ey, r: 6, fill: 'rgba(244, 185, 92, 0.25)',
      stroke: '#ffe0a3', 'stroke-width': 2,
    }));
  }

  svg.replaceChildren(...hijos);
}

async function cargarModelo() {
  dom.avisoError.hidden = true;
  try {
    const resp = await fetch('modelo.json');
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const datos = await resp.json();
    if (!datos || !Array.isArray(datos.etapas) || datos.etapas.length === 0) {
      throw new Error('El formato de modelo.json no contiene etapas.');
    }

    estado.modelo = datos;
    estado.etapaIdx = datos.etapas.length - 1;
    dom.selectorEtapa.min = '0';
    dom.selectorEtapa.max = String(datos.etapas.length - 1);
    dom.selectorEtapa.value = String(estado.etapaIdx);
    dom.selectorEtapa.disabled = false;
    dom.btnMapaCalor.disabled = false;

    actualizarInfoEtapa();
    if (estado.modo === 'jugar' && estado.partidaPrincipal && estado.partidaPrincipal.paso > 0) {
      anunciar('Modelo cargado en segundo plano.');
      actualizarFranjaIA();
    } else {
      reiniciarPartida({ mensajeAnuncio: 'Modelo cargado.' });
    }
  } catch (err) {
    estado.modelo = null;
    dom.selectorEtapa.disabled = true;
    dom.btnMapaCalor.disabled = true;
    dom.avisoError.hidden = false;
    dom.avisoErrorDetalle.textContent = `No se pudo cargar modelo.json (${err.message}). Puedes jugar tú sin la red.`;
    anunciar('No se pudo cargar modelo.json.');
    reiniciarPartida();
  }
}

function enlazarEventos() {
  dom.btnPortadaJugar.addEventListener('click', () => {
    cerrarPortada();
    cambiarModo('jugar');
    dom.canvasPrincipal.focus({ preventScroll: true });
  });

  dom.btnPortadaMirar.addEventListener('click', () => {
    cerrarPortada();
    cambiarModo('ver');
  });

  dom.btnsModo.forEach((btn) => {
    btn.addEventListener('click', () => {
      cerrarPortada();
      cambiarModo(btn.dataset.modo);
    });
  });

  dom.btnsVelocidad.forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = Number(btn.dataset.velocidad);
      if (v > 0) estado.velocidadPrevia = v;
      estado.velocidad = v;
      if (v === 0) sonido.silenciar();
      estado.ultimoPasoAuto = performance.now();
      actualizarControles();
    });
  });

  dom.listaRivales.append(...RIVALES.map((r) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn-vel';
    b.dataset.rival = r.id;
    b.textContent = mayuscula(r.nombre.slice(3));
    b.addEventListener('click', () => elegirRival(r));
    return b;
  }));
  actualizarRivales();

  dom.btnNocheHoy.addEventListener('click', () => {
    cerrarPortada();
    irANocheDeHoy();
  });

  dom.btnOtraNoche.addEventListener('click', () => {
    cerrarPortada();
    otraNoche();
  });

  dom.btnReiniciar.addEventListener('click', () => {
    cerrarPortada();
    reiniciarPartida({ mensajeAnuncio: 'Partida reiniciada.' });
  });

  dom.btnReintentar.addEventListener('click', () => cargarModelo());
  dom.btnSonido.addEventListener('click', () => alternarSonido());

  dom.btnFinJugar.addEventListener('click', () => reiniciarPartida({ mensajeAnuncio: 'Nueva ronda en esta noche.' }));
  dom.btnFinOtra.addEventListener('click', () => otraNoche());
  dom.btnFinRepasar.addEventListener('click', () => abrirRepaso());
  dom.btnCerrarRepaso.addEventListener('click', () => cerrarRepaso());
  dom.btnFinCompartir.addEventListener('click', () => copiarResultadoHoy());

  dom.selectorEtapa.addEventListener('input', () => {
    estado.etapaIdx = Number(dom.selectorEtapa.value);
    actualizarInfoEtapa();
    if (estado.enRepaso) {
      abrirRepaso();
    } else {
      reiniciarPartida({ mensajeAnuncio: `Etapa cambiada a ${fmtEntero.format(etapaActual()?.pasos ?? 0)} pasos.` });
    }
  });

  dom.btnMapaCalor.addEventListener('click', () => {
    estado.mostrarMapaCalor = !estado.mostrarMapaCalor;
    dom.btnMapaCalor.setAttribute('aria-checked', String(estado.mostrarMapaCalor));
    actualizarMapaCalor();
    estado.vistaPrincipal.dibujar();
    if (estado.modo === 'contra') estado.vistaRed.dibujar();
    anunciar(estado.mostrarMapaCalor ? 'Mapa de calor activado.' : 'Mapa de calor desactivado.');
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const activo = document.activeElement;
    if (activo && activo.tagName === 'INPUT' && activo.type !== 'range') return;

    const tecla = e.key;
    let accion = -1;
    if (tecla === 'ArrowUp' || tecla === 'w' || tecla === 'W') accion = 0;
    else if (tecla === 'ArrowRight' || tecla === 'd' || tecla === 'D') accion = 1;
    else if (tecla === 'ArrowDown' || tecla === 's' || tecla === 'S') accion = 2;
    else if (tecla === 'ArrowLeft' || tecla === 'a' || tecla === 'A') accion = 3;

    if (accion >= 0) {
      if ((estado.modo !== 'jugar' && estado.modo !== 'contra') || estado.portadaVisible || estado.enRepaso) return;
      if (activo && activo.id === 'selector-etapa' && (tecla === 'ArrowLeft' || tecla === 'ArrowRight')) return;
      e.preventDefault();

      const ahora = performance.now();
      if (e.repeat) {
        if (!estado.teclaActiva || estado.teclaActiva.accion !== accion) {
          estado.teclaActiva = { key: tecla, accion, inicio: ahora };
        }
        return;
      }

      estado.teclaActiva = { key: tecla, accion, inicio: ahora };
      const cadencia = movimientoReducido() ? 0 : CADENCIA_PASO_MS;
      if (ahora - estado.ultimoPasoHumano >= cadencia) {
        estado.bufferAccion = null;
        ejecutarMovimientoHumano(accion, ahora);
      } else {
        estado.bufferAccion = accion;
      }
      return;
    }

    if (tecla === 'r' || tecla === 'R') {
      e.preventDefault();
      cerrarPortada();
      reiniciarPartida({ mensajeAnuncio: 'Partida reiniciada.' });
      return;
    }

    if (tecla === 'n' || tecla === 'N') {
      e.preventDefault();
      cerrarPortada();
      otraNoche();
      return;
    }

    if (tecla === 'm' || tecla === 'M') {
      e.preventDefault();
      alternarSonido();
      return;
    }

    if (tecla === ' ') {
      const enInteractivo = activo && ['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA'].includes(activo.tagName);
      if (enInteractivo) return;
      const viendoRed = estado.modo === 'ver'
        || (estado.modo === 'contra' && Boolean(estado.partidaPrincipal?.fin) && !estado.partidaRed?.fin);
      if (!viendoRed) return;
      e.preventDefault();
      if (estado.velocidad === 0) {
        estado.velocidad = estado.velocidadPrevia || 1;
        estado.ultimoPasoAuto = performance.now();
      } else {
        estado.velocidadPrevia = estado.velocidad;
        estado.velocidad = 0;
        sonido.silenciar();
      }
      actualizarControles();
      anunciar(estado.velocidad === 0 ? 'Pausa.' : 'En marcha.');
    }
  }, { passive: false });

  window.addEventListener('keyup', (e) => {
    if (estado.teclaActiva && estado.teclaActiva.key === e.key) {
      estado.teclaActiva = null;
    }
  });

  window.addEventListener('blur', () => {
    estado.teclaActiva = null;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      estado.teclaActiva = null;
      sonido.silenciar();
    }
  });

  dom.btnsDir.forEach((btn) => {
    btn.addEventListener('click', () => ejecutarMovimientoHumano(Number(btn.dataset.dir)));
  });

  // Deslizar (swipe) sobre la plaza principal
  let gesto = null;
  dom.canvasPrincipal.addEventListener('pointerdown', (e) => {
    if ((estado.modo !== 'jugar' && estado.modo !== 'contra') || estado.portadaVisible || estado.enRepaso) return;
    gesto = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  dom.canvasPrincipal.addEventListener('pointerup', (e) => {
    if (!gesto || gesto.id !== e.pointerId) return;
    const dx = e.clientX - gesto.x;
    const dy = e.clientY - gesto.y;
    gesto = null;
    if (Math.hypot(dx, dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      ejecutarMovimientoHumano(dx > 0 ? 1 : 3);
    } else {
      ejecutarMovimientoHumano(dy > 0 ? 2 : 0);
    }
  });
  dom.canvasPrincipal.addEventListener('pointercancel', () => { gesto = null; });

  window.addEventListener('resize', () => {
    estado.vistaPrincipal.ajustarTamano();
    estado.vistaPrincipal.dibujar();
    if (estado.modo === 'contra') {
      estado.vistaRed.ajustarTamano();
      estado.vistaRed.dibujar();
    }
  });

  if (typeof ResizeObserver === 'function') {
    const obs = new ResizeObserver(() => {
      estado.vistaPrincipal.ajustarTamano();
      estado.vistaPrincipal.dibujar();
      if (estado.modo === 'contra') {
        estado.vistaRed.ajustarTamano();
        estado.vistaRed.dibujar();
      }
    });
    obs.observe(dom.canvasPrincipal.parentElement);
    obs.observe(dom.canvasRed.parentElement);
  }
}

function iniciar() {
  estado.semilla = leerSemillaInicial();
  sincronizarUrlSemilla({ actualizarUrl: estado.semillaDesdeUrl });
  actualizarMarcaEnDom();
  actualizarBotonSonido();
  aplicarLayoutModo();
  enlazarEventos();
  reiniciarPartida();
  estado.rafId = requestAnimationFrame(bucle);
  cargarModelo();
}

iniciar();
