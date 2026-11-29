import type { PassType, Ticket as TicketData } from "@/lib/types";
import { normalize } from "./text";

/**
 * Boleto de acceso. Sabe reconocerse a partir del contenido de un QR,
 * de su código o del documento del titular.
 */
export class Ticket {
  /** Prefijo del contenido de los QR que genera EventSmart. */
  static readonly QR_PREFIX = "EVENTSMART:";

  constructor(
    readonly code: string,
    readonly holder: string,
    readonly doc: string,
    readonly pass: PassType,
    readonly zone: string,
    readonly gate: string,
    readonly adult: boolean,
  ) {}

  static from(t: TicketData): Ticket {
    return new Ticket(t.code, t.holder, t.doc, t.pass, t.zone, t.gate, t.adult);
  }

  /** Convierte lo leído o tecleado ("EVENTSMART:TKT-99214", "10.892.441-k") en clave de búsqueda. */
  static keyFromInput(input: string): string {
    const raw = input.trim().toUpperCase();
    return normalize(raw.startsWith(Ticket.QR_PREFIX) ? raw.slice(Ticket.QR_PREFIX.length) : raw);
  }

  /** Formato básico de documento (RUT/cédula/DNI): 6–12 caracteres, termina en dígito o K. */
  static isDocFormat(s: string): boolean {
    return /^[0-9]{5,11}[0-9K]$/.test(normalize(s));
  }

  /** Busca en una lista el boleto que corresponde a la entrada (QR, código o documento). */
  static find<T extends TicketData>(list: readonly T[], input: string): T | undefined {
    const key = Ticket.keyFromInput(input);
    if (!key) return undefined;
    return list.find((t) => normalize(t.code) === key || normalize(t.doc) === key);
  }

  matches(input: string): boolean {
    return Ticket.find([this], input) !== undefined;
  }

  get isVip(): boolean {
    return this.pass !== "General";
  }

  /** Contenido a codificar en el QR. */
  get qrPayload(): string {
    return `${Ticket.QR_PREFIX}${this.code}`;
  }

  toJSON(): TicketData {
    return { code: this.code, holder: this.holder, doc: this.doc, pass: this.pass, zone: this.zone, gate: this.gate, adult: this.adult };
  }
}
