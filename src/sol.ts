/** Posición del sol (fórmulas abreviadas de la NOAA, error de minutos) con la hora oficial de la península. */
const RAD = Math.PI / 180;

/** Último domingo del mes (0 = enero), como día del mes. */
const ultimoDomingo = (anio: number, mes: number) => {
  const fin = new Date(Date.UTC(anio, mes + 1, 0));
  return fin.getUTCDate() - fin.getUTCDay();
};

/** Horas que adelanta el reloj oficial respecto a UTC: 2 en verano, 1 en invierno (el día del cambio entero). */
export function desfaseOficial(anio: number, mes: number, dia: number) {
  const f = Date.UTC(anio, mes - 1, dia);
  return f >= Date.UTC(anio, 2, ultimoDomingo(anio, 2)) && f < Date.UTC(anio, 9, ultimoDomingo(anio, 9)) ? 2 : 1;
}

/** `fecha` AAAA-MM-DD y `hora` oficial (0-24). Devuelve grados (acimut desde el norte, hacia el este) y el vector
 *  unitario hacia el sol en ejes de la escena: x este, y arriba, z sur. */
export function posicionSol(fecha: string, hora: number, lat: number, lon: number) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const utc = hora - desfaseOficial(anio, mes, dia);
  const n = (Date.UTC(anio, mes - 1, dia) - Date.UTC(anio, 0, 0)) / 86400000;
  const g = ((2 * Math.PI) / 365) * (n - 1 + (utc - 12) / 24);
  const ecuacion = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const d = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const angulo = ((utc * 60 + ecuacion + 4 * lon) / 4 - 180) * RAD, f = lat * RAD;
  const elevacion = Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(angulo));
  const acimut = Math.atan2(Math.sin(angulo), Math.cos(angulo) * Math.sin(f) - Math.tan(d) * Math.cos(f)) + Math.PI;
  const dir: [number, number, number] = [Math.cos(elevacion) * Math.sin(acimut), Math.sin(elevacion), -Math.cos(elevacion) * Math.cos(acimut)];
  return { elevacion: elevacion / RAD, acimut: ((acimut / RAD) % 360 + 360) % 360, dir };
}
