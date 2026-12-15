/** Hora local del dispositivo "HH:MM:SS" (reloj de la puerta, también sin conexión). */
export const clock = (d: Date = new Date()) => d.toTimeString().slice(0, 8);
