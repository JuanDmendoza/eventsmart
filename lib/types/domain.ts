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
  capacity: number;
  imageUrl: string | null;
};

export type PassType = "General" | "VIP Lounge" | "VIP Gold" | "Fast-Track / Palco";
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
  /** Por qué un boleto existente se rechaza ("invalid"), o si falló la conexión. */
  reason?: "cancelled" | "error";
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

/** Boleto del cliente en sesión, con su evento. */
export type MyTicket = {
  code: string;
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
};

export type UserRole = "admin" | "staff" | "user";

export type UserProfile = {
  name: string;
  firstName: string;
  initials: string;
  dni?: string;
  role?: UserRole;
};
