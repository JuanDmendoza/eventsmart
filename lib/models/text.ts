/** Deja solo letras y números en mayúscula: "10.892.441-k" → "10892441K". */
export const normalize = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Hora local "HH:MM:SS". */
export const clock = (d: Date = new Date()) => d.toTimeString().slice(0, 8);
