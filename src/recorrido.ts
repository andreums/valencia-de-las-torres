/** Recorrido guiado: paradas a pie con un texto y, si se quiere, leído por la voz del navegador.
 *  Los textos solo cuentan lo que la réplica documenta de cada sitio. */
export interface ParadaGuiada { titulo: string; texto: string; x: number; z: number; mira: [number, number] }

export const PARADAS_06139: ParadaGuiada[] = [
  { titulo: "Plaza de España", x: -3569, z: 4416, mira: [-3575, 4437],
    texto: "Aquí está el Ayuntamiento. La plaza se ha modelado sin la carpa, con la planta del Catastro y el aspecto visto a ojo." },
  { titulo: "Iglesia de Nuestra Señora de la Asunción", x: -3404, z: 4368, mira: [-3422, 4337],
    texto: "La planta es la del Catastro; las formas y las alturas se han estimado a ojo. Las campanas suenan desde su torre." },
  { titulo: "Calle de la Iglesia", x: -3492.5, z: 4392, mira: [-3482.5, 4399.4],
    texto: "Cal, zócalos y rejas. Las fachadas son aproximadas, dibujadas por tramos. En las tardes de verano los vecinos sacan la silla a la puerta." },
  { titulo: "Calles del Castillo", x: -3332, z: 4405.2, mira: [-3336.5, 4396.3],
    texto: "Primera y Segunda del Castillo: cal, zócalos y rejas, con fachadas aproximadas dibujadas por tramos." },
  { titulo: "Plaza del Pilar", x: -3480, z: 4250, mira: [-3460, 4251.6],
    texto: "Empedrado, farola, poyo y la nave del portón verde. El entorno es aproximado." },
  { titulo: "Restaurante Bar Sol", x: -3482.5, z: 4104, mira: [-3488.5, 4096],
    texto: "Junto a la carretera, en la EX-103. A mediodía y por la tarde hay gente en la terraza." },
  { titulo: "Parque de la Presa", x: -3122, z: 4270, mira: [-3092, 4284],
    texto: "Entrada, pasarela y vallado junto al badén del arroyo Riscal. El cauce se ha medido con el LiDAR del PNOA." },
  { titulo: "Los coches y la gente", x: -3562, z: 4423, mira: [-3565, 4400],
    texto: "Son ambientación inventada: no representan a nadie real. Ahora puedes seguir por tu cuenta, a pie, en coche o volando." },
];

export function crearRecorrido(paradas: ParadaGuiada[], ir: (p: ParadaGuiada) => void) {
  const panel = document.createElement("div");
  panel.id = "recorrido";
  panel.hidden = true;
  panel.innerHTML = `<strong></strong><p></p><div><button type="button">‹ Anterior</button><span></span><button type="button">Siguiente ›</button>`
    + `<button type="button" aria-pressed="false">🔈 Voz</button><button type="button" aria-label="Salir del recorrido">✕</button></div>`;
  document.body.append(panel);
  const [titulo, texto, cuenta] = ["strong", "p", "span"].map((s) => panel.querySelector(s)!);
  const [antes, despues, voz, salir] = panel.querySelectorAll("button");
  const habla = "speechSynthesis" in window ? speechSynthesis : null;
  voz.hidden = !habla;
  let k = 0, conVoz = false;
  const leer = () => {
    habla?.cancel();
    if (!conVoz || !habla || panel.hidden) return;
    const frase = new SpeechSynthesisUtterance(`${paradas[k].titulo}. ${paradas[k].texto}`);
    frase.lang = "es-ES";
    habla.speak(frase);
  };
  const poner = (n: number) => {
    k = Math.max(0, Math.min(paradas.length - 1, n));
    panel.hidden = false;
    titulo.textContent = paradas[k].titulo;
    texto.textContent = paradas[k].texto;
    cuenta.textContent = `${k + 1} / ${paradas.length}`;
    antes.disabled = k === 0;
    despues.disabled = k === paradas.length - 1;
    ir(paradas[k]);
    leer();
  };
  const cerrar = () => { panel.hidden = true; habla?.cancel(); };
  antes.onclick = () => poner(k - 1);
  despues.onclick = () => poner(k + 1);
  voz.onclick = () => { conVoz = !conVoz; voz.setAttribute("aria-pressed", String(conVoz)); voz.textContent = conVoz ? "🔊 Voz" : "🔈 Voz"; leer(); };
  salir.onclick = cerrar;
  return { empezar: () => poner(0), cerrar };
}
