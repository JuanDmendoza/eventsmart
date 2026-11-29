/**
 * Aforo de un evento, puerta o recinto (ocupación actual vs. máximo).
 */
export class Capacity {
  /** Umbral (en %) a partir del cual se considera "casi lleno". */
  static readonly ALMOST_FULL_PCT = 90;

  constructor(
    readonly current: number,
    readonly max: number,
  ) {
    if (max < 0 || current < 0) throw new Error("El aforo no puede ser negativo.");
  }

  /** Porcentaje ocupado con un decimal (0–100). */
  get percent(): number {
    if (this.max === 0) return 0;
    return Math.round((this.current / this.max) * 1000) / 10;
  }

  /** Porcentaje libre con un decimal. */
  get remainingPercent(): number {
    return Math.round((100 - this.percent) * 10) / 10;
  }

  /** Cupos disponibles. */
  get available(): number {
    return Math.max(0, this.max - this.current);
  }

  get isFull(): boolean {
    return this.current >= this.max;
  }

  get isAlmostFull(): boolean {
    return this.percent >= Capacity.ALMOST_FULL_PCT;
  }

  /** Devuelve un nuevo aforo con `n` personas más (no muta). */
  add(n = 1): Capacity {
    return new Capacity(this.current + n, this.max);
  }

  toJSON() {
    return { current: this.current, max: this.max };
  }
}
