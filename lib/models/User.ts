import type { UserProfile, UserRole } from "@/lib/types";

/**
 * Usuario autenticado (cliente, staff o administrador).
 */
export class User {
  constructor(
    readonly name: string,
    readonly role: UserRole = "user",
    readonly dni?: string,
    readonly email?: string,
  ) {}

  static from(p: Pick<UserProfile, "name" | "role" | "dni"> & { email?: string }): User {
    return new User(p.name, p.role ?? "user", p.dni, p.email);
  }

  get firstName(): string {
    return this.name.trim().split(/\s+/)[0] ?? "";
  }

  /** "Sofía Velázquez" → "SV". */
  get initials(): string {
    return this.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");
  }

  get isAdmin(): boolean {
    return this.role === "admin";
  }

  /** Staff y admin pueden validar accesos. */
  get canValidate(): boolean {
    return this.role === "staff" || this.role === "admin";
  }

  /** Ruta de inicio según el rol. */
  get homePath(): string {
    return this.role === "admin" ? "/admin" : this.role === "staff" ? "/staff" : "/mis-boletos";
  }

  toJSON(): UserProfile {
    return { name: this.name, firstName: this.firstName, initials: this.initials, dni: this.dni, role: this.role };
  }
}
