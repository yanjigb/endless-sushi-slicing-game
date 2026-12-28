/**
 * BigNum: mantissa/exponent large number representation.
 * value = m * 10^e, with 1 <= |m| < 10 (or m = 0).
 * Safe for arbitrarily large progression without integer overflow.
 * Serialized as a string ("m|e") for JSON-safe persistence.
 */
export class BigNum {
  m: number;
  e: number;

  constructor(m = 0, e = 0) {
    this.m = m;
    this.e = e;
    this.normalize();
  }

  static from(n: number): BigNum {
    if (!isFinite(n) || n === 0) return new BigNum(0, 0);
    const e = Math.floor(Math.log10(Math.abs(n)));
    return new BigNum(n / Math.pow(10, e), e);
  }

  static zero(): BigNum {
    return new BigNum(0, 0);
  }

  clone(): BigNum {
    return new BigNum(this.m, this.e);
  }

  normalize(): this {
    if (this.m === 0 || !isFinite(this.m)) {
      this.m = 0;
      this.e = 0;
      return this;
    }
    const a = Math.abs(this.m);
    if (a >= 10 || a < 1) {
      const shift = Math.floor(Math.log10(a));
      this.m = this.m / Math.pow(10, shift);
      this.e += shift;
    }
    // Snap small float error for integer-like values
    if (this.e < 15) {
      const v = this.m * Math.pow(10, this.e);
      const r = Math.round(v);
      if (Math.abs(v - r) < 1e-9 && r !== 0) {
        const e2 = Math.floor(Math.log10(Math.abs(r)));
        this.m = r / Math.pow(10, e2);
        this.e = e2;
      }
    }
    return this;
  }

  isZero(): boolean {
    return this.m === 0;
  }

  add(o: BigNum | number): BigNum {
    const b = typeof o === 'number' ? BigNum.from(o) : o;
    if (b.isZero()) return this.clone();
    if (this.isZero()) return b.clone();
    const diff = this.e - b.e;
    if (diff > 17) return this.clone();
    if (diff < -17) return b.clone();
    if (diff >= 0) return new BigNum(this.m + b.m / Math.pow(10, diff), this.e);
    return new BigNum(b.m + this.m / Math.pow(10, -diff), b.e);
  }

  addInPlace(o: BigNum | number): this {
    const r = this.add(o);
    this.m = r.m;
    this.e = r.e;
    return this;
  }

  mul(o: BigNum | number): BigNum {
    const b = typeof o === 'number' ? BigNum.from(o) : o;
    return new BigNum(this.m * b.m, this.e + b.e);
  }

  cmp(o: BigNum | number): number {
    const b = typeof o === 'number' ? BigNum.from(o) : o;
    if (this.isZero() && b.isZero()) return 0;
    if (this.isZero()) return b.m > 0 ? -1 : 1;
    if (b.isZero()) return this.m > 0 ? 1 : -1;
    if (this.e !== b.e) return this.e > b.e ? 1 : -1;
    return this.m > b.m ? 1 : this.m < b.m ? -1 : 0;
  }

  gte(o: BigNum | number): boolean {
    return this.cmp(o) >= 0;
  }

  /** Approximate JS number (may be Infinity for huge values). */
  toNumber(): number {
    return this.m * Math.pow(10, this.e);
  }

  /** log10 of the value (for progression curves). */
  log10(): number {
    if (this.isZero()) return -Infinity;
    return Math.log10(Math.abs(this.m)) + this.e;
  }

  serialize(): string {
    return `${this.m}|${this.e}`;
  }

  static deserialize(s: string | undefined | null): BigNum {
    if (!s) return BigNum.zero();
    const [m, e] = s.split('|').map(Number);
    if (!isFinite(m) || !isFinite(e)) return BigNum.zero();
    return new BigNum(m, e);
  }

  toString(): string {
    return formatBig(this);
  }
}

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function formatBig(n: BigNum | number, precise = false): string {
  const b = typeof n === 'number' ? BigNum.from(n) : n;
  if (b.isZero()) return '0';
  const e = b.e;
  if (e < 3 || (precise && e < 6)) {
    return Math.round(b.toNumber()).toLocaleString('en-US');
  }
  const group = Math.floor(e / 3);
  if (group < SUFFIXES.length) {
    const v = b.m * Math.pow(10, e - group * 3);
    const str = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
    return `${str}${SUFFIXES[group]}`;
  }
  return `${b.m.toFixed(2)}e${e}`;
}

export function formatNum(n: number): string {
  return formatBig(BigNum.from(n));
}
