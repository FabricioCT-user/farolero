// Síntesis procedural de audio con Web Audio API, sin archivos externos.

const CLAVE_PREF = 'farolero_sonido';
const ACEITE_INICIAL = 40;
const LADO = 7;
const UMBRAL_AVISO = 6;
const MAX_VOCES = 10;

// Pentatónica cálida en registro medio (Re4..Sol5) para encadenar rellenos.
const ESCALA_PENTA = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

function limitar(v, min, max) {
  return Math.min(Math.max(v, min), max);
}

function panDeX(x, amplitud) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return 0;
  return limitar(((x / (LADO - 1)) * 2 - 1) * amplitud, -0.95, 0.95);
}

function valorRampa(rampa, t) {
  if (t <= rampa.t0) return rampa.v0;
  if (t >= rampa.t1 || rampa.t1 <= rampa.t0) return rampa.v1;
  return rampa.v0 + (rampa.v1 - rampa.v0) * ((t - rampa.t0) / (rampa.t1 - rampa.t0));
}

function desconectar(nodo) {
  if (!nodo || typeof nodo.disconnect !== 'function') return;
  try {
    nodo.disconnect();
  } catch {
    // Nodo ya desconectado.
  }
}

function obtenerConstructorAudio() {
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

function esContextoOffline(ctx) {
  return typeof globalThis.OfflineAudioContext === 'function' && ctx instanceof globalThis.OfflineAudioContext;
}

export class Sonido {
  constructor(opciones = {}) {
    this._ctxExterno = opciones.contexto || null;
    this._reloj = typeof opciones.reloj === 'function' ? opciones.reloj : null;
    this._almacen = opciones.almacenamiento === undefined ? null : opciones.almacenamiento;

    this._ctx = null;
    this._master = null;
    this._compresor = null;
    this._salida = null;
    this._bufRosa = null;
    this._bufBlanco = null;

    this._ambiente = null;
    this._voces = [];
    this._silenciado = false;

    this._pie = 0;
    this._semilla = 0x9e3779b9;
    this._ultimoPaso = -1;
    this._tUltimoPaso = -10;
    this._tUltimaPisada = -10;
    this._tUltimoRelleno = -10;
    this._pasoUltimoRelleno = -100;
    this._cadenaRelleno = 0;
    this._tUltimaRacha = -10;
    this._tUltimoAviso = -10;
    this._tUltimoFin = -10;
    this._tUltimoAmbiente = -10;

    this._quitarGesto = null;
    this._activo = this._soportado() ? this._leerPreferencia() : false;
    if (this._activo) {
      this._esperarPrimerGesto();
    }
  }

  get activo() {
    return this._activo;
  }

  alternar() {
    this._limpiarEsperaGesto();
    if (!this._activo) {
      if (!this._asegurarContexto()) {
        this._activo = false;
        this._guardarPreferencia(false);
        return false;
      }
      this._activo = true;
      this._silenciado = false;
      this._guardarPreferencia(true);
      this._reanudarContexto();
      return true;
    }

    this._activo = false;
    this._guardarPreferencia(false);
    this.silenciar();
    return false;
  }

  silenciar() {
    this._silenciado = true;
    if (!this._ctx) return;
    const t = this._ahora();
    this._interrumpirVoces(t);
    this._detenerAmbiente(t, 0.045);
  }

  paso(partida, info = {}) {
    if (!this._activo || !this._ctx) return;
    this._reanudarContexto();

    const t = this._ahora();
    const pasoNum = typeof partida?.paso === 'number' ? partida.paso : -1;
    const dtPaso = t - this._tUltimoPaso;
    this._tUltimoPaso = t;

    if (pasoNum >= 0 && pasoNum <= this._ultimoPaso) {
      this._cadenaRelleno = 0;
      this._pasoUltimoRelleno = -100;
      this._tUltimoAviso = -10;
    }
    this._ultimoPaso = pasoNum;
    this._silenciado = false;

    const cap = typeof partida?.capacidad === 'number' ? partida.capacidad : ACEITE_INICIAL;
    const faroles = Array.isArray(partida?.faroles) ? partida.faroles : [];
    const enFin = Boolean(partida?.fin);

    if (!enFin) {
      this._actualizarAmbiente(t, cap);
    }

    this._depurarVoces(t);

    const rapido = dtPaso >= 0 && dtPaso < 0.04;
    const rellenado = typeof info?.rellenado === 'number' ? info.rellenado : -1;
    const racha = typeof info?.racha === 'number' ? info.racha : -1;

    if (rellenado >= 0) {
      const pasosDesde = pasoNum >= 0 ? pasoNum - this._pasoUltimoRelleno : -1;
      const encadenado =
        (pasosDesde > 0 && pasosDesde <= 8) ||
        (pasosDesde < 0 && t - this._tUltimoRelleno <= 2.4);
      this._cadenaRelleno = encadenado
        ? Math.min(this._cadenaRelleno + 1, ESCALA_PENTA.length - 1)
        : 0;
      this._pasoUltimoRelleno = pasoNum;

      if (t - this._tUltimoRelleno >= (rapido ? 0.13 : 0.075)) {
        this._tUltimoRelleno = t;
        const fx = faroles[rellenado]?.x ?? partida?.x ?? 3;
        this._tocarRelleno(t, this._cadenaRelleno, panDeX(fx, 0.55), rapido ? 0.8 : 1);
      }
    }

    const minPisada = rapido ? 0.16 : 0.105;
    if (t - this._tUltimaPisada >= minPisada) {
      this._tUltimaPisada = t;
      const px = typeof partida?.x === 'number' ? partida.x : 3;
      this._tocarPisada(t, panDeX(px, 0.42), rapido ? 0.62 : 1);
    }

    if (racha >= 0 && t - this._tUltimaRacha >= (rapido ? 0.34 : 0.24)) {
      this._tUltimaRacha = t;
      const rx = faroles[racha]?.x ?? 3;
      this._tocarRacha(t, panDeX(rx, 0.78), rapido ? 0.78 : 1);
    }

    if (!enFin && faroles.length > 0) {
      let minAceite = Infinity;
      for (let i = 0; i < faroles.length; i++) {
        const a = faroles[i]?.aceite;
        if (typeof a === 'number' && a < minAceite) minAceite = a;
      }
      if (minAceite > 0 && minAceite <= UMBRAL_AVISO) {
        const intervalo = 0.36 + ((minAceite - 1) / (UMBRAL_AVISO - 1)) * 0.79;
        if (t - this._tUltimoAviso >= intervalo) {
          this._tUltimoAviso = t;
          this._tocarAviso(t, minAceite);
        }
      }
    }
  }

  fin(partida) {
    if (!this._activo || this._silenciado || !this._ctx) return;
    this._reanudarContexto();

    const t = this._ahora();
    if (t - this._tUltimoFin < 0.5) return;
    this._tUltimoFin = t;
    this._cadenaRelleno = 0;
    this._pasoUltimoRelleno = -100;

    this._depurarVoces(t);
    this._detenerAmbiente(t, 1.4);

    const faroles = Array.isArray(partida?.faroles) ? partida.faroles : [];
    const apagado = faroles.length === 0 || faroles.some((f) => f.aceite <= 0);
    this._tocarFin(t, apagado);
  }

  _soportado() {
    return Boolean(this._ctxExterno || obtenerConstructorAudio());
  }

  _obtenerAlmacen() {
    if (this._almacen === false) return null;
    if (this._almacen) return this._almacen;
    try {
      return globalThis.localStorage || null;
    } catch {
      return null;
    }
  }

  _leerPreferencia() {
    try {
      const almacen = this._obtenerAlmacen();
      return almacen ? almacen.getItem(CLAVE_PREF) === '1' : false;
    } catch {
      return false;
    }
  }

  _guardarPreferencia(valor) {
    try {
      const almacen = this._obtenerAlmacen();
      if (almacen) almacen.setItem(CLAVE_PREF, valor ? '1' : '0');
    } catch {
      // Almacenamiento bloqueado o sin cuota.
    }
  }

  _esperarPrimerGesto() {
    if (typeof globalThis.window === 'undefined') return;
    const win = globalThis.window;
    if (typeof win.addEventListener !== 'function') return;

    const alGesto = () => {
      this._limpiarEsperaGesto();
      if (!this._activo) return;
      if (this._asegurarContexto()) {
        this._reanudarContexto();
      }
    };
    const opts = { capture: true, passive: true };
    win.addEventListener('pointerdown', alGesto, opts);
    win.addEventListener('keydown', alGesto, opts);
    this._quitarGesto = () => {
      win.removeEventListener('pointerdown', alGesto, opts);
      win.removeEventListener('keydown', alGesto, opts);
    };
  }

  _limpiarEsperaGesto() {
    if (!this._quitarGesto) return;
    this._quitarGesto();
    this._quitarGesto = null;
  }

  _ahora() {
    if (this._reloj) return Math.max(0, this._reloj());
    return this._ctx ? Math.max(0, this._ctx.currentTime || 0) : 0;
  }

  _siguienteAzar() {
    let x = this._semilla | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this._semilla = x;
    return (x >>> 0) / 4294967296;
  }

  _asegurarContexto() {
    if (this._ctx) return this._ctx;

    let ctx = this._ctxExterno;
    if (!ctx) {
      const Ctor = obtenerConstructorAudio();
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
      } catch {
        return null;
      }
    }

    try {
      const master = ctx.createGain();
      master.gain.value = 0.85;

      const salida = ctx.createGain();
      salida.gain.value = 0.82;

      let compresor = null;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        compresor = ctx.createDynamicsCompressor();
        compresor.threshold.value = -10;
        compresor.knee.value = 14;
        compresor.ratio.value = 8;
        compresor.attack.value = 0.003;
        compresor.release.value = 0.16;
        master.connect(compresor);
        compresor.connect(salida);
      } else {
        master.connect(salida);
      }
      salida.connect(ctx.destination);

      this._ctx = ctx;
      this._master = master;
      this._compresor = compresor;
      this._salida = salida;
      this._bufRosa = this._crearRuidoRosa(ctx, 4.0);
      this._bufBlanco = this._crearRuidoBlanco(ctx, 0.6);
      return ctx;
    } catch {
      this._ctx = null;
      return null;
    }
  }

  _reanudarContexto() {
    const ctx = this._ctx;
    if (!ctx || esContextoOffline(ctx)) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        // Ignorar si aún no hay gesto válido.
      }
    }
  }

  _crearRuidoRosa(ctx, segundos) {
    const tasa = ctx.sampleRate || 44100;
    const largo = Math.max(1024, Math.floor(tasa * segundos));
    const solape = Math.min(Math.floor(tasa * 0.25), Math.floor(largo / 4));
    const total = largo + solape;
    const bruto = new Float32Array(total);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    let maxAbs = 0;
    for (let i = 0; i < total; i++) {
      const blanco = this._siguienteAzar() * 2 - 1;
      b0 = 0.99886 * b0 + blanco * 0.0555179;
      b1 = 0.99332 * b1 + blanco * 0.0750759;
      b2 = 0.96900 * b2 + blanco * 0.1538520;
      b3 = 0.86650 * b3 + blanco * 0.3104856;
      b4 = 0.55000 * b4 + blanco * 0.5329522;
      b5 = -0.7616 * b5 - blanco * 0.0168980;
      const v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + blanco * 0.5362;
      b6 = blanco * 0.115926;
      bruto[i] = v;
      const abs = Math.abs(v);
      if (abs > maxAbs) maxAbs = abs;
    }

    const buf = ctx.createBuffer(1, largo, tasa);
    const canal = buf.getChannelData(0);
    const escala = maxAbs > 0 ? 0.72 / maxAbs : 0;

    for (let i = 0; i < largo; i++) {
      if (i < solape) {
        const alfa = i / solape;
        canal[i] = (bruto[i] * alfa + bruto[largo + i] * (1 - alfa)) * escala;
      } else {
        canal[i] = bruto[i] * escala;
      }
    }
    return buf;
  }

  _crearRuidoBlanco(ctx, segundos) {
    const tasa = ctx.sampleRate || 44100;
    const largo = Math.max(512, Math.floor(tasa * segundos));
    const buf = ctx.createBuffer(1, largo, tasa);
    const canal = buf.getChannelData(0);
    for (let i = 0; i < largo; i++) {
      canal[i] = (this._siguienteAzar() * 2 - 1) * 0.85;
    }
    return buf;
  }

  _crearPaneador(pan, t) {
    if (typeof this._ctx.createStereoPanner !== 'function') return null;
    const nodo = this._ctx.createStereoPanner();
    nodo.pan.setValueAtTime(limitar(pan, -0.95, 0.95), t);
    return nodo;
  }

  _conectarDestino(origen, pan, t, nodos) {
    const paneador = this._crearPaneador(pan, t);
    if (paneador) {
      origen.connect(paneador);
      paneador.connect(this._master);
      nodos.push(paneador);
      return paneador;
    }
    origen.connect(this._master);
    return null;
  }

  _paramAmbiente(cap) {
    const frio = limitar((ACEITE_INICIAL - cap) / (ACEITE_INICIAL - 1), 0, 1);
    return {
      frio,
      nivel: 0.13 + frio * 0.17,
      frec: 250 + frio * 170,
      profundidadFrec: 65 + frio * 35,
    };
  }

  _actualizarAmbiente(t, cap) {
    const p = this._paramAmbiente(cap);

    if (!this._ambiente) {
      const ctx = this._ctx;
      const fuente = ctx.createBufferSource();
      fuente.buffer = this._bufRosa;
      fuente.loop = true;

      const filtro = ctx.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.Q.setValueAtTime(1.35, t);
      filtro.frequency.setValueAtTime(p.frec, t);

      const gananciaRespiro = ctx.createGain();
      gananciaRespiro.gain.setValueAtTime(1.0, t);

      const ganancia = ctx.createGain();
      ganancia.gain.setValueAtTime(0, t);
      ganancia.gain.linearRampToValueAtTime(p.nivel, t + 0.45);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.14, t);

      const lfoFiltro = ctx.createGain();
      lfoFiltro.gain.setValueAtTime(p.profundidadFrec, t);

      const lfoNivel = ctx.createGain();
      lfoNivel.gain.setValueAtTime(0.18, t);

      fuente.connect(filtro);
      filtro.connect(gananciaRespiro);
      gananciaRespiro.connect(ganancia);
      ganancia.connect(this._master);

      lfo.connect(lfoFiltro);
      lfoFiltro.connect(filtro.frequency);
      lfo.connect(lfoNivel);
      lfoNivel.connect(gananciaRespiro.gain);

      fuente.start(t);
      lfo.start(t);

      this._ambiente = {
        fuente,
        lfo,
        filtro,
        lfoFiltro,
        ganancia,
        nodos: [fuente, filtro, gananciaRespiro, ganancia, lfo, lfoFiltro, lfoNivel],
        rampaNivel: { t0: t, v0: 0, t1: t + 0.45, v1: p.nivel },
        rampaFrec: { t0: t, v0: p.frec, t1: t, v1: p.frec },
        rampaProf: { t0: t, v0: p.profundidadFrec, t1: t, v1: p.profundidadFrec },
      };
      this._tUltimoAmbiente = t;
      return;
    }

    if (t - this._tUltimoAmbiente < 0.14) return;
    this._tUltimoAmbiente = t;

    const amb = this._ambiente;
    const nivelActual = valorRampa(amb.rampaNivel, t);
    if (Math.abs(nivelActual - p.nivel) > 0.002) {
      amb.ganancia.gain.cancelScheduledValues(t);
      amb.ganancia.gain.setValueAtTime(nivelActual, t);
      amb.ganancia.gain.linearRampToValueAtTime(p.nivel, t + 0.4);
      amb.rampaNivel = { t0: t, v0: nivelActual, t1: t + 0.4, v1: p.nivel };
    }

    const frecActual = valorRampa(amb.rampaFrec, t);
    if (Math.abs(frecActual - p.frec) > 3) {
      amb.filtro.frequency.cancelScheduledValues(t);
      amb.filtro.frequency.setValueAtTime(frecActual, t);
      amb.filtro.frequency.linearRampToValueAtTime(p.frec, t + 0.45);
      amb.rampaFrec = { t0: t, v0: frecActual, t1: t + 0.45, v1: p.frec };

      const profActual = valorRampa(amb.rampaProf, t);
      amb.lfoFiltro.gain.cancelScheduledValues(t);
      amb.lfoFiltro.gain.setValueAtTime(profActual, t);
      amb.lfoFiltro.gain.linearRampToValueAtTime(p.profundidadFrec, t + 0.45);
      amb.rampaProf = { t0: t, v0: profActual, t1: t + 0.45, v1: p.profundidadFrec };
    }
  }

  _detenerAmbiente(t, duracion) {
    const amb = this._ambiente;
    if (!amb) return;
    this._ambiente = null;

    const nivelActual = valorRampa(amb.rampaNivel, t);
    const tCero = t + Math.max(0.02, duracion);
    const tParada = tCero + 0.015;

    amb.ganancia.gain.cancelScheduledValues(t);
    amb.ganancia.gain.setValueAtTime(nivelActual, t);
    amb.ganancia.gain.linearRampToValueAtTime(0, tCero);

    this._registrarVoz(0, tParada, [amb.lfo, amb.fuente], amb.nodos, [amb.ganancia]);

    try {
      amb.fuente.stop(tParada);
    } catch {
      for (const nodo of amb.nodos) desconectar(nodo);
    }
    try {
      amb.lfo.stop(tParada);
    } catch {
      // Ya detenido.
    }
  }

  _depurarVoces(t) {
    if (this._voces.length === 0) return;
    let w = 0;
    for (let i = 0; i < this._voces.length; i++) {
      const v = this._voces[i];
      if (!v.limpiada && v.fin > t) {
        this._voces[w++] = v;
      }
    }
    this._voces.length = w;
  }

  _reservarVoz(prioridad, t) {
    this._depurarVoces(t);
    if (this._voces.length < MAX_VOCES) return true;
    if (prioridad <= 2) return false;

    let idx = -1;
    for (let i = 0; i < this._voces.length; i++) {
      const v = this._voces[i];
      if (v.prioridad < prioridad && (idx < 0 || v.prioridad < this._voces[idx].prioridad)) {
        idx = i;
      }
    }
    if (idx < 0) return false;

    const [victima] = this._voces.splice(idx, 1);
    victima.interrumpir(t);
    return true;
  }

  _registrarVoz(prioridad, fin, fuentes, nodos, ganancias) {
    const voz = {
      prioridad,
      fin,
      limpiada: false,
      finalizar: () => {
        if (voz.limpiada) return;
        voz.limpiada = true;
        for (const nodo of nodos) desconectar(nodo);
        const i = this._voces.indexOf(voz);
        if (i >= 0) this._voces.splice(i, 1);
      },
      interrumpir: (t) => {
        if (voz.limpiada) return;
        for (const g of ganancias) {
          try {
            g.gain.cancelScheduledValues(t);
            g.gain.setTargetAtTime(0.0001, t, 0.007);
          } catch {
            // Ignorar si ya terminó.
          }
        }
        const tParada = t + 0.045;
        voz.fin = Math.min(voz.fin, tParada);
        for (const s of fuentes) {
          try {
            s.stop(tParada);
          } catch {
            // Ya detenido.
          }
        }
      },
    };

    const principal = fuentes[fuentes.length - 1];
    if (principal) {
      principal.onended = voz.finalizar;
    }
    this._voces.push(voz);
  }

  _interrumpirVoces(t) {
    const activas = this._voces.splice(0, this._voces.length);
    for (const voz of activas) {
      voz.interrumpir(t);
    }
  }

  _tocarPisada(t, pan, escala) {
    if (!this._reservarVoz(1, t)) return;
    const ctx = this._ctx;
    this._pie = 1 - this._pie;
    const varA = this._siguienteAzar();
    const varB = this._siguienteAzar();

    const nodos = [];
    const salidaVoz = ctx.createGain();
    salidaVoz.gain.setValueAtTime(1, t);
    nodos.push(salidaVoz);
    this._conectarDestino(salidaVoz, pan + (this._pie ? 0.05 : -0.05), t, nodos);

    const ruido = ctx.createBufferSource();
    ruido.buffer = this._bufBlanco;
    const filtroR = ctx.createBiquadFilter();
    filtroR.type = 'bandpass';
    filtroR.frequency.setValueAtTime(700 + this._pie * 130 + varA * 220, t);
    filtroR.Q.setValueAtTime(1.8 + varB * 0.7, t);

    const gRuido = ctx.createGain();
    const ampR = (0.095 + varB * 0.03) * escala;
    gRuido.gain.setValueAtTime(0, t);
    gRuido.gain.linearRampToValueAtTime(ampR, t + 0.005);
    gRuido.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
    gRuido.gain.linearRampToValueAtTime(0, t + 0.048);

    ruido.connect(filtroR);
    filtroR.connect(gRuido);
    gRuido.connect(salidaVoz);

    const golpe = ctx.createOscillator();
    golpe.type = 'triangle';
    golpe.frequency.setValueAtTime(132 + this._pie * 14 + varA * 18, t);
    golpe.frequency.exponentialRampToValueAtTime(60 + varB * 10, t + 0.042);

    const filtroG = ctx.createBiquadFilter();
    filtroG.type = 'lowpass';
    filtroG.frequency.setValueAtTime(260, t);

    const gGolpe = ctx.createGain();
    const ampG = (0.065 + varA * 0.02) * escala;
    gGolpe.gain.setValueAtTime(0, t);
    gGolpe.gain.linearRampToValueAtTime(ampG, t + 0.004);
    gGolpe.gain.exponentialRampToValueAtTime(0.0001, t + 0.044);
    gGolpe.gain.linearRampToValueAtTime(0, t + 0.05);

    golpe.connect(filtroG);
    filtroG.connect(gGolpe);
    gGolpe.connect(salidaVoz);

    nodos.push(ruido, filtroR, gRuido, golpe, filtroG, gGolpe);

    const desplazamiento = varA * Math.max(0.05, this._bufBlanco.duration - 0.08);
    const tFin = t + 0.055;
    ruido.start(t, desplazamiento, 0.055);
    golpe.start(t);
    golpe.stop(tFin);

    this._registrarVoz(1, tFin, [ruido, golpe], nodos, [gRuido, gGolpe]);
  }

  _tocarRelleno(t, indiceEscala, pan, escala) {
    if (!this._reservarVoz(4, t)) return;
    const ctx = this._ctx;
    const nodos = [];
    const f0 = ESCALA_PENTA[limitar(indiceEscala, 0, ESCALA_PENTA.length - 1)];

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1, t);
    nodos.push(bus);
    this._conectarDestino(bus, pan, t, nodos);

    // Soplo cálido de llama al prenderse el aceite.
    const soplo = ctx.createBufferSource();
    soplo.buffer = this._bufRosa;
    const filtroSoplo = ctx.createBiquadFilter();
    filtroSoplo.type = 'bandpass';
    filtroSoplo.Q.setValueAtTime(1.5, t);
    filtroSoplo.frequency.setValueAtTime(260, t);
    filtroSoplo.frequency.exponentialRampToValueAtTime(740, t + 0.07);
    filtroSoplo.frequency.exponentialRampToValueAtTime(340, t + 0.24);

    const gSoplo = ctx.createGain();
    gSoplo.gain.setValueAtTime(0, t);
    gSoplo.gain.linearRampToValueAtTime(0.30 * escala, t + 0.025);
    gSoplo.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    gSoplo.gain.linearRampToValueAtTime(0, t + 0.255);

    soplo.connect(filtroSoplo);
    filtroSoplo.connect(gSoplo);
    gSoplo.connect(bus);
    nodos.push(soplo, filtroSoplo, gSoplo);

    // Nota cálida tipo campanilla (tres parciales suaves).
    const filtroCamp = ctx.createBiquadFilter();
    filtroCamp.type = 'lowpass';
    filtroCamp.frequency.setValueAtTime(2400, t);
    filtroCamp.connect(bus);
    nodos.push(filtroCamp);

    const parciales = [
      [1, 0.25 * escala, 0.65],
      [2.002, 0.06 * escala, 0.32],
      [2.998, 0.022 * escala, 0.16],
    ];
    const fuentes = [soplo];
    const ganancias = [gSoplo];

    const desplazamiento = this._siguienteAzar() * Math.max(0.1, this._bufRosa.duration - 0.35);
    soplo.start(t, desplazamiento, 0.26);

    let principal = null;
    for (let i = 0; i < parciales.length; i++) {
      const [razon, amp, dur] = parciales[i];
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0 * razon, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.009);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.015);

      osc.connect(g);
      g.connect(filtroCamp);
      osc.start(t);
      osc.stop(t + dur + 0.02);

      nodos.push(osc, g);
      ganancias.push(g);
      if (i === 0) principal = osc;
      else fuentes.push(osc);
    }
    fuentes.push(principal);

    this._registrarVoz(4, t + 0.64, fuentes, nodos, ganancias);
  }

  _tocarRacha(t, panObjetivo, escala) {
    if (!this._reservarVoz(2, t)) return;
    const ctx = this._ctx;
    const nodos = [];
    const varF = (this._siguienteAzar() - 0.5) * 90;

    const fuente = ctx.createBufferSource();
    fuente.buffer = this._bufRosa;

    const filtro = ctx.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.Q.setValueAtTime(5.8, t);
    filtro.frequency.setValueAtTime(430 + varF, t);
    filtro.frequency.exponentialRampToValueAtTime(860 + varF, t + 0.13);
    filtro.frequency.exponentialRampToValueAtTime(330, t + 0.39);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.38 * escala, t + 0.075);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.39);
    g.gain.linearRampToValueAtTime(0, t + 0.41);

    fuente.connect(filtro);
    filtro.connect(g);
    nodos.push(fuente, filtro, g);

    const lado = panObjetivo >= 0 ? -1 : 1;
    const panInicio = limitar(panObjetivo + lado * 0.5, -0.95, 0.95);
    const panFin = limitar(panObjetivo - lado * 0.25, -0.95, 0.95);
    const paneador = this._conectarDestino(g, panInicio, t, nodos);
    if (paneador) {
      paneador.pan.linearRampToValueAtTime(panFin, t + 0.38);
    }

    const desplazamiento = this._siguienteAzar() * Math.max(0.1, this._bufRosa.duration - 0.5);
    const tFin = t + 0.42;
    fuente.start(t, desplazamiento, 0.42);

    this._registrarVoz(2, tFin, [fuente], nodos, [g]);
  }

  _tocarAviso(t, minAceite) {
    if (!this._reservarVoz(3, t)) return;
    const ctx = this._ctx;
    const urg = limitar((UMBRAL_AVISO + 1 - minAceite) / UMBRAL_AVISO, 0.15, 1);
    const amp = 0.19 + urg * 0.15;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(66 + urg * 8, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    osc.frequency.setValueAtTime(56 + urg * 6, t + 0.145);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.245);

    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.setValueAtTime(150, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.135);
    g.gain.setValueAtTime(0.0001, t + 0.145);
    g.gain.linearRampToValueAtTime(amp * 0.65, t + 0.158);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    g.gain.linearRampToValueAtTime(0, t + 0.285);

    osc.connect(filtro);
    filtro.connect(g);
    g.connect(this._master);

    const tFin = t + 0.295;
    osc.start(t);
    osc.stop(tFin);

    this._registrarVoz(3, tFin, [osc], [osc, filtro, g], [g]);
  }

  _tocarFin(t, apagado) {
    if (!this._reservarVoz(5, t)) return;
    const ctx = this._ctx;
    const nodos = [];
    const fuentes = [];
    const ganancias = [];

    // Llama que se ahoga.
    const llama = ctx.createBufferSource();
    llama.buffer = this._bufRosa;
    const filtroLlama = ctx.createBiquadFilter();
    filtroLlama.type = 'lowpass';
    filtroLlama.Q.setValueAtTime(1.1, t);
    filtroLlama.frequency.setValueAtTime(980, t);
    filtroLlama.frequency.exponentialRampToValueAtTime(130, t + 0.48);

    const gLlama = ctx.createGain();
    gLlama.gain.setValueAtTime(0, t);
    gLlama.gain.linearRampToValueAtTime(0.34, t + 0.025);
    gLlama.gain.exponentialRampToValueAtTime(0.0001, t + 0.50);
    gLlama.gain.linearRampToValueAtTime(0, t + 0.52);

    llama.connect(filtroLlama);
    filtroLlama.connect(gLlama);
    gLlama.connect(this._master);

    const desplazamiento = this._siguienteAzar() * Math.max(0.1, this._bufRosa.duration - 0.6);
    llama.start(t, desplazamiento, 0.53);
    nodos.push(llama, filtroLlama, gLlama);
    fuentes.push(llama);
    ganancias.push(gLlama);

    // Campana lejana de la plaza.
    const tCamp = t + 0.18;
    const filtroCamp = ctx.createBiquadFilter();
    filtroCamp.type = 'lowpass';
    filtroCamp.frequency.setValueAtTime(1250, tCamp);
    filtroCamp.frequency.exponentialRampToValueAtTime(660, tCamp + 2.1);
    filtroCamp.connect(this._master);
    nodos.push(filtroCamp);

    const parciales = [
      [196.0, 0.24, 2.3],
      [293.66, 0.145, 1.8],
      [apagado ? 349.23 : 369.99, 0.08, 1.35],
      [440.0, 0.045, 0.95],
    ];

    let masLargo = null;
    for (let i = 0; i < parciales.length; i++) {
      const [frec, amp, dur] = parciales[i];
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frec, tCamp);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0, tCamp);
      g.gain.linearRampToValueAtTime(amp, tCamp + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, tCamp + dur);
      g.gain.linearRampToValueAtTime(0, tCamp + dur + 0.02);

      osc.connect(g);
      g.connect(filtroCamp);
      osc.start(tCamp);
      osc.stop(tCamp + dur + 0.025);

      nodos.push(osc, g);
      ganancias.push(g);
      if (i === 0) masLargo = osc;
      else fuentes.push(osc);
    }
    fuentes.push(masLargo);

    this._registrarVoz(5, tCamp + 2.28, fuentes, nodos, ganancias);
  }
}
