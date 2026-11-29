import type { AccessType, Attendee as AttendeeData, AttendeeStatus } from "@/lib/types";

/**
 * Asistente registrado en el padrón de un evento.
 */
export class Attendee {
  constructor(
    readonly code: string,
    readonly hash: string,
    readonly name: string,
    readonly doc: string,
    readonly access: AccessType,
    readonly issued: string,
    private _status: AttendeeStatus,
  ) {}

  static from(a: AttendeeData): Attendee {
    return new Attendee(a.code, a.hash, a.name, a.doc, a.access, a.issued, a.status);
  }

  get status(): AttendeeStatus {
    return this._status;
  }

  get hasCheckedIn(): boolean {
    return this._status === "Ingresado";
  }

  get isCancelled(): boolean {
    return this._status === "Cancelado";
  }

  /** Registra el ingreso. Falla si ya ingresó o si el boleto está cancelado. */
  checkIn(): void {
    if (this.isCancelled) throw new Error(`El boleto ${this.code} está cancelado.`);
    if (this.hasCheckedIn) throw new Error(`El boleto ${this.code} ya fue utilizado.`);
    this._status = "Ingresado";
  }

  cancel(): void {
    if (this.hasCheckedIn) throw new Error(`No se puede cancelar: ${this.code} ya ingresó.`);
    this._status = "Cancelado";
  }

  toJSON(): AttendeeData {
    return { code: this.code, hash: this.hash, name: this.name, doc: this.doc, access: this.access, issued: this.issued, status: this._status };
  }
}
