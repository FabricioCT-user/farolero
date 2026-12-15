// El suelo de la plaza, iluminado en la GPU con WebGL2.
// Los adoquines se calculan una vez (relieve, tono y charcos); la luz, en cada fotograma.

import { FAROLES, LADO } from './juego.js';

const VERTICES = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`;

const COMUN = `#version 300 es
precision highp float;
uniform float lado, margen;
out vec4 color;

vec2 casilla() {
  vec2 uv = vec2(gl_FragCoord.x, lado - gl_FragCoord.y) / lado;
  return (uv - margen) / (1. - 2. * margen) * ${LADO}.;
}
vec2 azar2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(azar2(i).x, azar2(i + vec2(1, 0)).x, f.x),
             mix(azar2(i + vec2(0, 1)).x, azar2(i + vec2(1, 1)).x, f.x), f.y);
}
float nube(vec2 p) { return ruido(p) * .55 + ruido(p * 2.1 + 7.) * .3 + ruido(p * 4.3 + 3.) * .15; }
`;

const ADOQUINES = `${COMUN}
// x: altura, y: tono de la piedra
vec2 piedra(vec2 p) {
  bool dentro = all(greaterThan(p, vec2(0))) && all(lessThan(p, vec2(${LADO}.)));
  vec2 borde = min(fract(p), 1. - fract(p));
  float b = min(borde.x, borde.y);
  if (dentro && b < .03) return vec2(.72 + .1 * ruido(p * 30.), .95);
  vec2 q = p * (dentro ? 5. : 6.5), i = floor(q), f = fract(q);
  float f1 = 9., f2 = 9.;
  vec2 id = i;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 v = vec2(x, y), o = .5 + (azar2(i + v) - .5) * .62;
    float d = length(v + o - f);
    if (d < f1) { f2 = f1; f1 = d; id = i + v; } else if (d < f2) f2 = d;
  }
  float h = smoothstep(.0, .34, f2 - f1);
  h = h * (.8 + .2 * azar2(id + 9.).x) + .1 * ruido(p * 38.);
  return vec2(h, .5 + .4 * azar2(id).x);
}
void main() {
  vec2 p = casilla();
  float e = .014;
  vec2 c = piedra(p);
  vec2 n = vec2(piedra(p + vec2(e, 0)).x - piedra(p - vec2(e, 0)).x,
                piedra(p + vec2(0, e)).x - piedra(p - vec2(0, e)).x);
  float charco = smoothstep(.53, .60, nube(p * .8 + 4.)) * (1. - .5 * smoothstep(.6, 1., c.x));
  n *= mix(1., .12, charco);
  color = vec4(clamp(n * .55 + .5, 0., 1.), c.y * (.35 + .65 * c.x), charco);
}`;

const ILUMINAR = `${COMUN}
uniform sampler2D suelo;
uniform vec4 faroles[${FAROLES}];  // x, y, intensidad, calidez (0 rojizo, 1 ámbar)
uniform vec4 farolero;             // x, y, luz de la pértiga, sombra
uniform vec3 destello;             // x, y, fuerza
uniform float tiempo;

const float ALTO = .95;

float sombra(vec2 p, vec2 luz) {
  vec2 r = luz - p, c = farolero.xy + vec2(0., .22) - p;
  float s = clamp(dot(c, r) / max(dot(r, r), 1e-4), 0., 1.);
  float d = length(c - r * s);
  float tapa = 1. - smoothstep(.52, .72, s * ALTO);
  return 1. - farolero.w * .96 * tapa * (1. - smoothstep(.12, .17 + .2 * (1. - s), d)) * smoothstep(0., .06, s);
}
void main() {
  vec2 p = casilla();
  vec4 s = texture(suelo, gl_FragCoord.xy / lado);
  vec3 n = normalize(vec3(-(s.xy - .5) * 2.1, 1.));
  float charco = s.a;
  vec3 piedra = mix(vec3(.30, .33, .40), vec3(.52, .50, .48), s.z) * (.3 + s.z) * (1. - .62 * charco);
  vec3 vista = normalize(vec3(0., .55, 1.));

  vec3 luna = normalize(vec3(-.45, -.6, .75));
  vec3 luz = vec3(.030, .050, .105) * (.35 + .75 * max(dot(n, luna), 0.));
  vec3 brillo = vec3(.05, .08, .15) * pow(max(dot(n, normalize(luna + vista)), 0.), 40.) * .35;

  float niebla = nube(p * .55 + vec2(tiempo * .05, tiempo * .018));
  vec3 halo = vec3(.003, .005, .011) * niebla + vec3(.006, .011, .024) * charco;

  for (int i = 0; i < ${FAROLES}; i++) {
    vec4 f = faroles[i];
    if (f.z <= .001) continue;
    vec3 l = vec3(f.xy + vec2(0., .2) - p, ALTO);
    float d2 = dot(l.xy, l.xy);
    vec3 tono = mix(vec3(1., .20, .035), vec3(1., .50, .15), f.w);
    float alcance = 1.2 + 3.1 * f.z;
    float caida = f.z / (1. + 1.9 * d2) * pow(clamp(1. - d2 / (alcance * alcance), 0., 1.), 1.5);
    float sm = sombra(p, f.xy + vec2(0., .2));
    vec3 L = normalize(l);
    luz += tono * caida * sm * 1.75 * max(dot(n, L), 0.);
    float esp = pow(max(dot(n, normalize(L + vista)), 0.), mix(26., 90., charco));
    brillo += tono * caida * sm * esp * mix(.16, 2.4, charco);
    // Reflejo alargado del farol en los charcos
    vec2 r = p - f.xy - vec2(sin(p.y * 24. + tiempo * 1.3) * .018, 1.0);
    brillo += tono * f.z * charco * 1.1 * exp(-r.x * r.x * 60. - r.y * r.y * 2.2);
    halo += tono * f.z * .028 * exp(-d2 * 1.1) * (.5 + niebla);
  }
  vec3 m = vec3(farolero.xy + vec2(0., .1) - p, .6);
  float md = dot(m.xy, m.xy);
  luz += vec3(1., .72, .42) * farolero.z * .30 / (1. + 5. * md) * max(dot(n, normalize(m)), 0.);
  vec2 dd = p - destello.xy;
  luz += vec3(1., .5, .25) * destello.z * 1.3 * exp(-dot(dd, dd) * .9);

  // La sombra de contacto a los pies
  vec2 pie = (p - farolero.xy - vec2(0., .33)) / vec2(.24, .11);
  luz *= 1. - .6 * farolero.w * exp(-dot(pie, pie) * 1.4);

  vec2 fuera = max(max(-p, p - ${LADO}.), 0.);
  vec3 c = (piedra * luz + brillo) * (1. - .72 * smoothstep(0., .12, max(fuera.x, fuera.y))) + halo;
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  color = vec4(c + (azar2(gl_FragCoord.xy).x - .5) / 200., 1.);
}`;

function programa(gl, fuente) {
  const prog = gl.createProgram();
  for (const [tipo, texto] of [[gl.VERTEX_SHADER, VERTICES], [gl.FRAGMENT_SHADER, fuente]]) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.bindAttribLocation(prog, 0, 'a');
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const u = (nombre) => gl.getUniformLocation(prog, nombre);
  return { prog, u };
}

export class Suelo {
  /** Devuelve null si el navegador no tiene WebGL2: la vista dibuja entonces un suelo sencillo. */
  static crear() {
    try {
      return new Suelo();
    } catch (error) {
      console.warn('Plaza sin WebGL2:', error.message);
      return null;
    }
  }

  constructor() {
    this.canvas = document.createElement('canvas');
    this.perdido = false;
    this.canvas.addEventListener('webglcontextlost', () => { this.perdido = true; });
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) throw new Error('no disponible');
    this.gl = gl;
    this.adoquines = programa(gl, ADOQUINES);
    this.luz = programa(gl, ILUMINAR);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.textura = gl.createTexture();
    this.marco = gl.createFramebuffer();
  }

  _usar({ prog, u }, margen) {
    this.gl.useProgram(prog);
    this.gl.uniform1f(u('lado'), this.canvas.width);
    this.gl.uniform1f(u('margen'), margen);
  }

  ajustar(lado, margen) {
    if (this.canvas.width === lado && this.margen === margen) return;
    const { gl } = this;
    this.margen = margen;
    this.canvas.width = this.canvas.height = lado;
    gl.viewport(0, 0, lado, lado);
    gl.bindTexture(gl.TEXTURE_2D, this.textura);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, lado, lado, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.marco);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textura, 0);
    this._usar(this.adoquines, margen);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** faroles: 20 números; farolero: 4; destello: 3. Posiciones en casillas. */
  iluminar({ faroles, farolero, destello, tiempo }) {
    const { gl } = this;
    const { u } = this.luz;
    this._usar(this.luz, this.margen);
    gl.uniform4fv(u('faroles'), faroles);
    gl.uniform4fv(u('farolero'), farolero);
    gl.uniform3fv(u('destello'), destello);
    gl.uniform1f(u('tiempo'), tiempo);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.canvas;
  }
}
