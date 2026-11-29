import type { EventItem, EventStatus } from "@/lib/types";
import { Capacity } from "./Capacity";

const STATUS_LABEL: Record<EventStatus, string> = {
  live: "En vivo",
  selling: "En venta",
  upcoming: "Próximamente",
  done: "Finalizado",
};

/**
 * Evento / festival gestionado desde el panel de administración.
 */
export class Event {
  constructor(
    readonly id: string,
    readonly name: string,
    readonly day: string,
    readonly month: string,
    readonly dates: string,
    readonly venue: string,
    readonly status: EventStatus,
    readonly capacity: Capacity,
    readonly genre?: string,
  ) {}

  static from(e: EventItem): Event {
    return new Event(e.id, e.name, e.day, e.month, e.dates, e.venue, e.status, new Capacity(e.reserved, e.max), e.genre);
  }

  get statusLabel(): string {
    return STATUS_LABEL[this.status];
  }

  get isLive(): boolean {
    return this.status === "live";
  }

  get isFinished(): boolean {
    return this.status === "done";
  }

  /** Se pueden vender/reservar boletos. */
  get canSell(): boolean {
    return !this.isFinished && !this.capacity.isFull;
  }

  /** Objeto plano (serializable para pasar a Client Components). */
  toJSON(): EventItem {
    return {
      id: this.id,
      name: this.name,
      day: this.day,
      month: this.month,
      dates: this.dates,
      venue: this.venue,
      genre: this.genre,
      status: this.status,
      reserved: this.capacity.current,
      max: this.capacity.max,
    };
  }
}
