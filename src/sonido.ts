/** Un vehículo que puede oírse: `id` estable, posición y velocidad en m/s. */
export interface Motor { id: string; x: number; y: number; z: number; v: number; camion: boolean }
const VOCES = 5;

/** Pasos, cantos, viento, grillos y motores sintetizados con WebAudio (audio propio, sin archivos). Arranca tras una interacción. */
export type Firme = "acera" | "calzada" | "tierra";
const ZANCADA = 0.75;
const TIMBRE: Record<Firme, { frecuencia: number; tipo: BiquadFilterType; volumen: number; dura: number }> = {
  acera: { frecuencia: 2300, tipo: "bandpass", volumen: 0.5, dura: 0.07 },
  calzada: { frecuencia: 900, tipo: "bandpass", volumen: 0.45, dura: 0.09 },
  tierra: { frecuencia: 420, tipo: "lowpass", volumen: 0.35, dura: 0.14 },
};

export function crearSonido() {
  let analizador: AnalyserNode | null = null, fondo: ReturnType<typeof crearFondo> | null = null, lejano = 2, grillo = 0, arrullo = 9;
  let ctx: AudioContext | null = null, salida: GainNode | null = null, ruido: AudioBuffer | null = null, acumulado = 0, pie = 0;
  const estado = { lluvia: 0, silencio: false, cantos: 0, campanadas: 0, ladridos: 0, pasos: 0, motores: 0, ultimo: "" as Firme | "" };
  const activar = () => {
    if (!ctx) {
      ctx = new AudioContext();
      salida = ctx.createGain();
      salida.gain.value = estado.silencio ? 0 : 1;
      analizador = ctx.createAnalyser();
      salida.connect(analizador).connect(ctx.destination);
      ruido = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
      const d = ruido.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") void ctx.resume();
  };
  const paso = (firme: Firme) => {
    estado.pasos++;
    estado.ultimo = firme;
    if (!ctx || estado.silencio) return;
    const t = TIMBRE[firme], fuente = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), ganancia = ctx.createGain();
    fuente.buffer = ruido;
    filtro.type = t.tipo;
    filtro.frequency.value = t.frecuencia * (pie++ % 2 ? 0.9 : 1.08); // los dos pies no suenan igual
    ganancia.gain.setValueAtTime(t.volumen, ctx.currentTime);
    ganancia.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t.dura);
    fuente.connect(filtro).connect(ganancia).connect(salida!);
    fuente.start();
    fuente.stop(ctx.currentTime + t.dura);
  };
  /** Suma la distancia andada; suena una vez por zancada. */
  const andar = (metros: number, firme: Firme) => {
    if (metros <= 0.001 || metros > 1.5) return; // quieto, o salto a otra calle
    acumulado += metros;
    if (acumulado >= ZANCADA) { acumulado %= ZANCADA; paso(firme); }
  };
  /** Corta o devuelve todo lo que suena, también un canto a medias. */
  const silenciar = (si: boolean) => { estado.silencio = si; if (salida) salida.gain.value = si ? 0 : 1; };
  /** Un canto de 2 a 6 píos; `lado` de -1 (izquierda) a 1 (derecha). */
  const cantar = (volumen: number, lado: number) => {
    if (!ctx || ctx.state !== "running" || estado.silencio || estado.lluvia > 0.1) return; // con lluvia no cantan
    estado.cantos++;
    const panorama = ctx.createStereoPanner();
    panorama.pan.value = lado;
    panorama.connect(salida!);
    const tono = 2800 + Math.random() * 2200, caida = Math.random() < 0.5 ? 1.35 : 0.72;
    let t = ctx.currentTime;
    for (let i = 2 + Math.floor(Math.random() * 5); i > 0; i--) {
      const o = ctx.createOscillator(), g = ctx.createGain(), dura = 0.04 + Math.random() * 0.07;
      o.frequency.setValueAtTime(tono * (0.9 + Math.random() * 0.2), t);
      o.frequency.exponentialRampToValueAtTime(tono * caida, t + dura);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volumen * 0.25), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
      o.connect(g).connect(panorama);
      o.start(t);
      o.stop(t + dura + 0.02);
      t += dura + 0.03 + Math.random() * 0.08;
    }
  };
  /** Bucles continuos: viento y una voz (rodadura + motor) por cada vehículo cercano. */
  const crearFondo = () => {
    const c = ctx!, largo = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = largo.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const rumor = (tipo: BiquadFilterType, hz: number) => {
      const f = c.createBufferSource(), filtro = c.createBiquadFilter(), g = c.createGain();
      f.buffer = largo; f.loop = true;
      filtro.type = tipo; filtro.frequency.value = hz;
      g.gain.value = 0;
      f.connect(filtro).connect(g);
      f.start(0, Math.random() * 3);
      return { g, filtro };
    };
    const viento = rumor("lowpass", 320), hojas = rumor("highpass", 3500);
    const agua = rumor("highpass", 900), goteo = rumor("lowpass", 700);
    viento.g.connect(salida!); hojas.g.connect(salida!); agua.g.connect(salida!); goteo.g.connect(salida!);
    const voces = Array.from({ length: VOCES }, () => {
      const rueda = rumor("lowpass", 800), motor = c.createOscillator(), filtro = c.createBiquadFilter(), gm = c.createGain(), lado = c.createStereoPanner();
      motor.type = "sawtooth"; filtro.type = "lowpass"; filtro.frequency.value = 240; gm.gain.value = 0;
      motor.connect(filtro).connect(gm).connect(lado);
      rueda.g.connect(lado);
      lado.connect(salida!);
      motor.start();
      return { rueda, motor, gm, lado, id: "", d: 0 };
    });
    return { viento, hojas, agua, goteo, voces };
  };
  /** Un arrullo de tórtola: tres notas graves. */
  const arrullar = (volumen: number, lado: number) => {
    const panorama = ctx!.createStereoPanner();
    panorama.pan.value = lado;
    panorama.connect(salida!);
    [0, 0.34, 0.86].forEach((cuando, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + cuando, dura = i === 1 ? 0.42 : 0.24;
      o.frequency.setValueAtTime(520, t);
      o.frequency.linearRampToValueAtTime(455, t + dura);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volumen, t + 0.07);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
      o.connect(g).connect(panorama);
      o.start(t); o.stop(t + dura + 0.02);
    });
  };
  const chirriar = (volumen: number, lado: number) => { // un grillo: cuatro pulsos agudos
    const panorama = ctx!.createStereoPanner(), o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime;
    panorama.pan.value = lado;
    o.frequency.value = 4100 + Math.random() * 500;
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < 4; i++) {
      g.gain.linearRampToValueAtTime(volumen, t + i * 0.035 + 0.008);
      g.gain.linearRampToValueAtTime(0, t + i * 0.035 + 0.025);
    }
    o.connect(g).connect(panorama).connect(salida!);
    o.start(t); o.stop(t + 0.16);
  };
  /** Cada fotograma: `oido` es la posición del que escucha y `derecha` su eje derecho en el plano (x, z). */
  const ambiente = (dt: number, oido: { x: number; y: number; z: number }, derecha: [number, number], noche: number, motores: Motor[]) => {
    if (!ctx || ctx.state !== "running" || dt <= 0) return;
    fondo ??= crearFondo();
    const t = ctx.currentTime, hacia = (p: AudioParam, v: number, s = 0.12) => p.setTargetAtTime(v, t, s);
    const racha = 0.5 + 0.3 * Math.sin(t * 0.23) + 0.2 * Math.sin(t * 0.61 + 2);
    hacia(fondo.agua.g.gain, 0.09 * estado.lluvia, 0.5);
    hacia(fondo.goteo.g.gain, 0.16 * estado.lluvia, 0.5);
    hacia(fondo.viento.g.gain, (0.05 + 0.09 * racha) * (1 + 1.2 * estado.lluvia), 0.4);
    hacia(fondo.viento.filtro.frequency, 220 + 260 * racha, 0.4);
    hacia(fondo.hojas.g.gain, 0.004 + 0.012 * Math.max(0, racha - 0.4), 0.4);
    const lejos = (m: Motor) => Math.hypot(m.x - oido.x, m.y - oido.y, m.z - oido.z);
    const cercanos = motores.map((m) => ({ m, d: lejos(m) })).filter((e) => e.d < 110).sort((a, b) => a.d - b.d).slice(0, VOCES);
    for (const v of fondo.voces) if (v.id && !cercanos.some((e) => e.m.id === v.id)) { v.id = ""; hacia(v.gm.gain, 0); hacia(v.rueda.g.gain, 0); }
    for (const { m, d } of cercanos) {
      let v = fondo.voces.find((x) => x.id === m.id);
      if (!v) { v = fondo.voces.find((x) => !x.id)!; v.id = m.id; v.d = d; }
      const radial = Math.max(-25, Math.min(25, (d - v.d) / dt)), doppler = 343 / (343 + radial);
      v.d = d;
      const cerca = Math.min(1, 7 / Math.max(d, 1)) ** 1.3 * Math.max(0, 1 - d / 110), peso = m.camion ? 1.6 : 1;
      hacia(v.rueda.g.gain, cerca * peso * Math.min(1, m.v / 10) * 0.55);
      hacia(v.rueda.filtro.frequency, (m.camion ? 500 : 900) * doppler);
      hacia(v.motor.frequency, ((m.camion ? 42 : 68) + m.v * (m.camion ? 2.4 : 4.5)) * doppler, 0.08);
      hacia(v.gm.gain, cerca * peso * 0.22);
      hacia(v.lado.pan, Math.max(-1, Math.min(1, ((m.x - oido.x) * derecha[0] + (m.z - oido.z) * derecha[1]) / Math.max(d, 1))), 0.06);
    }
    estado.motores = cercanos.length;
    if (estado.silencio) return;
    if (estado.lluvia > 0.1) return;
    if (noche < 0.5) {
      if ((lejano -= dt) <= 0) { lejano = 0.7 + Math.random() * 2.8; cantar(0.05 + Math.random() * 0.13, Math.random() * 2 - 1); }
      if ((arrullo -= dt) <= 0) { arrullo = 12 + Math.random() * 25; arrullar(0.05, Math.random() * 1.6 - 0.8); }
    } else if ((grillo -= dt) <= 0) { grillo = 0.12 + Math.random() * 0.35; chirriar(0.008 + Math.random() * 0.025, Math.random() * 2 - 1); }
  };
  /** Un trueno: ruido grave que rueda unos segundos, `retraso` segundos después del relámpago. */
  const trueno = (volumen: number, retraso: number) => {
    if (!ctx || ctx.state !== "running" || estado.silencio) return;
    const t = ctx.currentTime + retraso, dura = 3 + Math.random() * 2;
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dura), ctx.sampleRate), d = b.getChannelData(0);
    let v = 0;
    for (let i = 0; i < d.length; i++) { v = v * 0.98 + (Math.random() * 2 - 1) * 0.14; d[i] = v; }
    const f = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), g = ctx.createGain();
    f.buffer = b;
    filtro.type = "lowpass";
    filtro.frequency.setValueAtTime(900 * volumen + 150, t);
    filtro.frequency.exponentialRampToValueAtTime(90, t + dura);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.01, volumen), t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + dura);
    f.connect(filtro).connect(g).connect(salida!);
    f.start(t);
    f.stop(t + dura);
  };
  /** Las horas: `golpes` campanadas. Cada una son parciales inarmónicos que se apagan despacio. Llamarla otra vez
   *  corta las que estuvieran sonando. */
  let badajo: GainNode | null = null;
  const campanadas = (golpes: number, volumen: number, lado: number, retraso: number) => {
    estado.campanadas = golpes;
    badajo?.disconnect();
    if (!ctx || ctx.state !== "running" || estado.silencio) return;
    const panorama = ctx.createStereoPanner();
    badajo = ctx.createGain();
    panorama.pan.value = lado;
    badajo.gain.value = volumen;
    badajo.connect(panorama).connect(salida!);
    for (let i = 0; i < golpes; i++) {
      const t = ctx.currentTime + retraso + i * 2.1;
      for (const [razon, fuerza, dura] of [[0.5, 0.25, 5], [1, 0.4, 3.6], [1.19, 0.25, 2.6], [1.5, 0.12, 1.8], [2, 0.2, 1.4], [2.74, 0.1, 0.8]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 392 * razon;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(fuerza, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
        o.connect(g).connect(badajo);
        o.start(t); o.stop(t + dura + 0.05);
      }
    }
  };
  /** Un tono que se desliza por un filtro: lo justo para un ladrido o un maullido. */
  const voz = (desde: number, hasta: number, dura: number, volumen: number, lado: number, cuando: number, filtro: number) => {
    const panorama = ctx!.createStereoPanner(), o = ctx!.createOscillator(), f = ctx!.createBiquadFilter(), g = ctx!.createGain(), t = ctx!.currentTime + cuando;
    panorama.pan.value = lado;
    o.type = "sawtooth";
    o.frequency.setValueAtTime(desde, t);
    o.frequency.exponentialRampToValueAtTime(hasta, t + dura);
    f.type = "bandpass"; f.frequency.value = filtro; f.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volumen, t + dura * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
    o.connect(f).connect(g).connect(panorama).connect(salida!);
    o.start(t); o.stop(t + dura + 0.02);
  };
  const callado = () => !ctx || ctx.state !== "running" || estado.silencio;
  const ladrar = (volumen: number, lado: number) => {
    if (callado()) return;
    estado.ladridos++;
    const tono = 380 + Math.random() * 220;
    for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) voz(tono, tono * 0.55, 0.13, volumen, lado, i * 0.28, 750);
  };
  const maullar = (volumen: number, lado: number) => {
    if (callado()) return;
    voz(520, 830, 0.25, volumen, lado, 0, 1100);
    voz(830, 430, 0.45, volumen, lado, 0.24, 1100);
  };
  const dormir = (si: boolean) => { if (ctx) void (si ? ctx.suspend() : ctx.resume()); };
  /** Agua localizada: un chorro continuo con borboteo. `poner` fija volumen (0–1) y lado (-1 a 1). */
  const chorro = (tono: number) => {
    let g: GainNode | null = null, lado: StereoPannerNode | null = null;
    return (volumen: number, panorama: number) => {
      if (!ctx || ctx.state !== "running") return;
      if (!g) {
        if (volumen <= 0) return;
        const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const f = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), borbotea = ctx.createOscillator(), vaiven = ctx.createGain();
        f.buffer = b; f.loop = true;
        filtro.type = "bandpass"; filtro.frequency.value = tono; filtro.Q.value = 1.6;
        borbotea.frequency.value = 6 + tono / 400; vaiven.gain.value = tono * 0.35;
        borbotea.connect(vaiven).connect(filtro.frequency);
        g = ctx.createGain(); g.gain.value = 0; lado = ctx.createStereoPanner();
        f.connect(filtro).connect(g).connect(lado).connect(salida!);
        f.start(); borbotea.start();
      }
      g.gain.setTargetAtTime(volumen, ctx.currentTime, 0.25);
      lado!.pan.setTargetAtTime(Math.max(-1, Math.min(1, panorama)), ctx.currentTime, 0.1);
    };
  };
  /** Cencerro: dos o tres golpes de chapa, cortos e inarmónicos. */
  const cencerro = (volumen: number, lado: number) => {
    if (callado()) return;
    const panorama = ctx!.createStereoPanner();
    panorama.pan.value = Math.max(-1, Math.min(1, lado));
    panorama.connect(salida!);
    for (let golpe = 0; golpe < 3; golpe++) {
      const t = ctx!.currentTime + golpe * 0.19 + Math.random() * 0.04;
      for (const [hz, fuerza] of [[540, 0.5], [803, 0.35], [1310, 0.2]]) {
        const o = ctx!.createOscillator(), g = ctx!.createGain();
        o.type = "square";
        o.frequency.value = hz * (0.99 + Math.random() * 0.02);
        g.gain.setValueAtTime(Math.max(0.0002, volumen * fuerza * (golpe ? 0.6 : 1)), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g).connect(panorama);
        o.start(t); o.stop(t + 0.24);
      }
    }
  };
  /** La cigüeña machaca el ajo: castañeteo seco del pico. */
  const crotorar = (volumen: number, lado: number) => {
    if (callado()) return;
    const panorama = ctx!.createStereoPanner();
    panorama.pan.value = lado;
    panorama.connect(salida!);
    let t = ctx!.currentTime;
    for (let i = 0; i < 22; i++) {
      const f = ctx!.createBufferSource(), filtro = ctx!.createBiquadFilter(), g = ctx!.createGain();
      f.buffer = ruido;
      filtro.type = "bandpass"; filtro.frequency.value = 1500; filtro.Q.value = 4;
      g.gain.setValueAtTime(volumen * Math.sin(Math.PI * (i + 1) / 23), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      f.connect(filtro).connect(g).connect(panorama);
      f.start(t); f.stop(t + 0.035);
      t += 0.11 - 0.05 * Math.sin(Math.PI * i / 22);
    }
  };
  /** Volumen eficaz de lo que está sonando (para las comprobaciones). */
  const nivel = () => {
    if (!analizador) return 0;
    const d = new Float32Array(analizador.fftSize);
    analizador.getFloatTimeDomainData(d);
    return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
  };
  return { cencerro, chorro, crotorar, trueno, campanadas, ladrar, maullar, activar, andar, cantar, ambiente, dormir, nivel, silenciar, estado };
}
