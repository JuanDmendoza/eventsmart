import type { Ticket as TicketData, ValidationStatus } from "@/lib/types";
import { Ticket } from "./Ticket";
import { clock } from "./text";

export type ValidationMethod = "qr" | "manual";
export type FirstUse = { time: string; gate: string };

export type ValidationResult<T extends TicketData = TicketData> = {
  status: ValidationStatus;
  input: string;
  method: ValidationMethod;
  time: string;
  at: number;
  ms: number;
  ticket?: T;
  /** Para "used": cuándo y dónde se usó por primera vez. */
  firstUse?: FirstUse;
};

/**
 * Valida boletos en una puerta: detecta códigos inexistentes y reingresos.
 * No depende de React; el hook `useValidator` lo envuelve.
 */
export class TicketValidator<T extends TicketData = TicketData> {
  private readonly used: Map<string, FirstUse>;

  constructor(
    private readonly tickets: readonly T[],
    readonly gate: string,
    used: Iterable<[string, FirstUse]> = [],
  ) {
    this.used = new Map(used);
  }

  find(input: string): T | undefined {
    return Ticket.find(this.tickets, input);
  }

  firstUseOf(code: string): FirstUse | undefined {
    return this.used.get(code);
  }

  /** Valida la entrada y, si es válida, marca el boleto como usado. */
  validate(input: string, method: ValidationMethod, now: Date = new Date()): ValidationResult<T> {
    const start = performance.now();
    const ticket = this.find(input);
    const prior = ticket ? this.used.get(ticket.code) : undefined;
    const status: ValidationStatus = !ticket ? "invalid" : prior ? "used" : "valid";

    if (ticket && status === "valid") {
      this.used.set(ticket.code, { time: clock(now).slice(0, 5), gate: this.gate });
    }

    return {
      status,
      input: input.trim(),
      method,
      time: clock(now),
      at: now.getTime(),
      ms: Math.max(1, Math.round(performance.now() - start)),
      ticket,
      firstUse: prior,
    };
  }

  /** Resumen de un historial de validaciones. */
  static stats(history: readonly { status: ValidationStatus }[]) {
    return {
      total: history.length,
      ok: history.filter((h) => h.status === "valid").length,
      duplicates: history.filter((h) => h.status === "used").length,
      invalid: history.filter((h) => h.status === "invalid").length,
    };
  }
}
