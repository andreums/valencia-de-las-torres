/** Balcón volado: puerta, losa con moldura, ménsulas y barandilla por tres lados. Lo comparten las calles en relieve y el resto del pueblo. */
export type Caja = (color: string, u: number, abajo: number, z: number, ancho: number, alto: number, fondo: number) => void;

export function balcon(caja: Caja, u: number, alto: number, w: number, h: number, puerta: string, marco: string, mensulas: boolean) {
  const hierro = "#23262a", persiana = "#e4e2dc";
  caja(marco, u, alto, 0.15, Math.min(1.15, w), h + 0.08, 0.08);
  caja("#27323b", u, alto, 0.2, Math.min(0.95, w - 0.2), h, 0.02);
  caja(puerta, u, alto, 0.215, 0.05, h, 0.02);
  caja(persiana, u, alto + h - 0.45, 0.235, Math.min(0.97, w - 0.18), 0.45, 0.04);
  caja("#cfcac0", u, alto - 0.12, 0.45, w, 0.12, 0.62);
  caja(marco, u, alto - 0.19, 0.36, w - 0.14, 0.07, 0.44);
  const canto = w / 2 - 0.03;
  for (const lado of [-1, 1]) {
    if (mensulas) {
      caja(marco, u + lado * (w / 2 - 0.16), alto - 0.3, 0.3, 0.09, 0.11, 0.32);
      caja(marco, u + lado * (w / 2 - 0.16), alto - 0.42, 0.22, 0.09, 0.12, 0.16);
    }
    for (const y of [alto + 0.07, alto + 0.98]) caja(hierro, u + lado * canto, y, 0.45, 0.04, 0.04, 0.56);
    for (const z of [0.33, 0.52]) caja(hierro, u + lado * canto, alto, z, 0.022, 0.99, 0.022);
  }
  for (const y of [alto + 0.07, alto + 0.98]) caja(hierro, u, y, 0.72, w - 0.03, 0.04, 0.04);
  for (let n = 0, num = Math.round((2 * canto) / 0.14); n <= num; n++) caja(hierro, u - canto + (n * 2 * canto) / num, alto, 0.72, 0.022, 0.99, 0.022);
}
