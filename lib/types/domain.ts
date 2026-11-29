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
