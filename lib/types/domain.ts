/* =========================================================
   Modelos de dominio compartidos en toda la aplicación.
   ========================================================= */

export type EventStatus = "live" | "selling" | "upcoming" | "done";

export type EventItem = {
  id: string;
  name: string;
  day: string;
  month: string;
  dates: string;
  venue: string;
  genre?: string;
  category?: EventCategory;
  status: EventStatus;
  reserved: number;
  max: number;
  /** URL pública de la imagen en Cloudinary. */
  image?: string;
};

export type EventCategory =
  // Música y cultura
  | "electronica"
  | "indie"
  | "urbano"
  | "cultural"
  // Deportes
  | "futbol"
  | "baloncesto"
  | "combate"
  | "atletismo"
  | "ciclismo"
  | "motor"
  | "otro_deporte";

/** Datos de un evento tal como se editan en el formulario del admin. */
export type EventInput = {
  id?: string;
  slug: string;
  name: string;
  venue: string;
  city: string;
  genre: string;
  category: EventCategory | "";
  status: EventStatus;
  startsOn: string; // YYYY-MM-DD
  endsOn: string;
  /** Hora de inicio "HH:MM" (hora de Colombia), o "" si no tiene. */
  startTime: string;
  /** Hora de cierre "HH:MM", o "" si no tiene. Menor que la de inicio = termina pasada la medianoche. */
  endTime: string;
  capacity: number;
  imageUrl: string | null;
  /** Texto de la ficha pública del evento. */
  description: string;
  /** Máximo de boletos vigentes que una cuenta puede tener para el evento. */
  maxPerUser: number;
  /** Si el cliente puede cancelar sus boletos sin usar antes del día del evento. */
  userCancellable: boolean;
  /** Pases a la venta al público; un pase ausente no se vende. */
  passes: PassOffer[];
};

/**
 * Un pase a la venta: precio en pesos colombianos (0 = gratis), zona asignada al boleto y
 * aforo propio (null = sin tope aparte del aforo del evento).
 */
export type PassOffer = { pass: PassType; price: number; zone: string; capacity: number | null };

/** Pase a la venta en la ficha pública, con cuántos quedan (null = sin tope propio). */
export type PublicPass = PassOffer & { left: number | null };

/** Nombre del pase: lo define cada evento (ver event_passes). */
export type PassType = string;
export type AccessType = "VIP" | "General" | "Fast-Track / Palco";
export type AttendeeStatus = "Ingresado" | "Confirmado" | "Cancelado";

export type Attendee = {
  code: string;
  hash: string;
  name: string;
  doc: string;
  access: AccessType;
  issued: string;
  status: AttendeeStatus;
  pass: PassType;
  zone: string;
  /** "Puerta 1 · Acceso General Norte", o null si no tiene puerta asignada. */
  gate: string | null;
  adult: boolean;
  /** Correo de la cuenta dueña del boleto, si tiene. */
  ownerEmail: string | null;
};

export type Ticket = {
  code: string;
  holder: string;
  doc: string;
  pass: PassType;
  zone: string;
  gate: string;
  adult: boolean;
};

export type ValidationStatus = "valid" | "used" | "invalid";

/** Una lectura en puerta (QR o manual), tal como queda en access_logs. */
export type ScanRecord = {
  id: number;
  status: ValidationStatus;
  /**
   * Por qué se rechaza: boleto cancelado, falla de conexión, validación pausada por el admin,
   * QR no auténtico o evento fuera de su fecha (closed: hoy no se admiten ingresos).
   */
  reason?: "cancelled" | "error" | "paused" | "forged" | "closed";
  /** Explicación para el staff cuando reason es "closed" (p. ej. "El evento empieza el 12 de diciembre…"). */
  detail?: string;
  /** Validada sin conexión con la copia local; pendiente de sincronizar (ver app/staff/_lib/offline.ts). */
  offline?: boolean;
  input: string;
  method: "qr" | "manual";
  /** Hora local "HH:MM:SS". */
  time: string;
  at: number;
  ticket?: Ticket;
  /** Para "used": cuándo y dónde fue el primer ingreso. */
  firstUse?: { time: string; gate: string };
};

/** Puesto de control: una puerta de un evento activo. */
export type StaffStation = {
  gateId: string;
  gateName: string;
  zone: string;
  terminal: string | null;
  eventId: string;
  eventName: string;
  eventStatus: EventStatus;
};

export type StationOccupancy = { checkedIn: number; reserved: number; capacity: number };

export type IncidentUrgency = "Baja" | "Media" | "Alta" | "Crítica";

/** Incidencia reportada por el staff en una puerta. */
export type IncidentReport = {
  id: number;
  type: string;
  urgency: IncidentUrgency;
  notes: string;
  photos: string[];
  /** Hora local "HH:MM:SS". */
  time: string;
};

/** Boleto del cliente en sesión, con su evento. */
export type MyTicket = {
  code: string;
  /** Contenido firmado del QR (ver lib/ticketQr.ts). */
  qr: string;
  pass: PassType;
  zone: string;
  status: AttendeeStatus;
  holder: string;
  doc: string;
  /** "Puerta 1 · Acceso General Norte", o null si no tiene puerta asignada. */
  gate: string | null;
  terminal: string | null;
  event: {
    id: string;
    name: string;
    venue: string;
    city: string | null;
    status: EventStatus;
    startsOn: string;
    /** "24 - 26 Octubre, 2026" */
    dates: string;
    capacity: number;
  };
  /** El cliente aún puede cancelarlo (sin usar, el evento lo permite y no ha empezado). */
  cancellable: boolean;
  /** Puede transferirlo a otra cuenta (sin usar y antes del día del evento). */
  transferable: boolean;
};

export type UserRole = "admin" | "staff" | "user";

export type UserProfile = {
  name: string;
  firstName: string;
  initials: string;
  dni?: string;
  role?: UserRole;
};
