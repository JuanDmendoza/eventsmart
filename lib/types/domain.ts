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
  status: EventStatus;
  reserved: number;
  max: number;
  /** URL pública de la imagen en Supabase Storage. */
  image?: string;
};

export type EventCategory = "electronica" | "indie" | "cultural" | "urbano";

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

export type UserRole = "admin" | "staff" | "user";

export type UserProfile = {
  name: string;
  firstName: string;
  initials: string;
  dni?: string;
  role?: UserRole;
};
