import { Token } from '../value-objects/Token';
import { ChainId } from '../value-objects/ChainId';

/**
 * Domain entity representing a token price in fiat currency at a specific point in time.
 * Used for caching and historical price data from external feeds.
 * 
 * @remarks
 * - Immutable price record from external data sources
 * - chainId is optional for tokens with global pricing (e.g., major tokens)
 * - source tracks the origin of price data for reliability assessment
 * - TTL-based freshness checking for cache invalidation
 * - Currency conversion utilities (rates provided by application layer)
 */
export class Price {
  readonly id?: string;
  readonly token: Token;
  readonly chainId?: ChainId;
  readonly priceFiat: number;
  readonly source: string;
  readonly fetchedAt: Date;

  private constructor(props: {
    id?: string;
    token: Token;
    chainId?: ChainId;
    priceFiat: number;
    source: string;
    fetchedAt: Date;
  }) {
    this.id = props.id;
    this.token = props.token;
    this.chainId = props.chainId;
    this.priceFiat = props.priceFiat;
    this.source = props.source;
    this.fetchedAt = props.fetchedAt;
  }

  /**
   * Creates a new Price instance with validation.
   * 
   * @param props - Price properties
   * @returns New Price instance
   * @throws Error if validation fails
   */
  static create(props: {
    id?: string;
    token: Token;
    chainId?: ChainId;
    priceFiat: number;
    source?: string;
    fetchedAt?: Date;
  }): Price {
    const {
      id,
      token,
      chainId,
      priceFiat,
      source = 'unknown',
      fetchedAt = new Date()
    } = props;

    // Validate price
    if (priceFiat < 0) {
      throw new Error(`Price cannot be negative: ${priceFiat}`);
    }

    if (!Number.isFinite(priceFiat)) {
      throw new Error(`Price must be a finite number: ${priceFiat}`);
    }

    // Validate source
    if (!source || source.trim().length === 0) {
      throw new Error('Price source cannot be empty');
    }

    // Validate fetch date (not too far in future)
    const now = new Date();
    const maxFutureMs = 5 * 60 * 1000; // 5 minutes tolerance for clock skew
    if (fetchedAt.getTime() > now.getTime() + maxFutureMs) {
      throw new Error(`Price fetch date too far in future: ${fetchedAt.toISOString()}`);
    }

    return new Price({
      id,
      token,
      chainId,
      priceFiat,
      source: source.trim(),
      fetchedAt
    });
  }

  /**
   * Checks if the price data is still fresh based on TTL.
   * 
   * @param ttlMinutes - Time-to-live in minutes
   * @param now - Current timestamp (defaults to now)
   * @returns True if price is within TTL window
   */
  isFresh(ttlMinutes: number, now: Date = new Date()): boolean {
    if (ttlMinutes <= 0) {
      return false;
    }

    const ttlMs = ttlMinutes * 60 * 1000;
    const ageMs = now.getTime() - this.fetchedAt.getTime();
    
    return ageMs <= ttlMs;
  }

  /**
   * Converts price to a different quote currency using provided exchange rate.
   * Note: Exchange rate conversion is handled by application layer.
   * 
   * @param quote - Target currency code
   * @param rate - Exchange rate from current currency to target
   * @returns Converted price value
   */
  toQuote(quote: string, rate: number): number {
    if (rate <= 0) {
      throw new Error(`Exchange rate must be positive: ${rate}`);
    }

    if (!Number.isFinite(rate)) {
      throw new Error(`Exchange rate must be finite: ${rate}`);
    }

    return this.priceFiat * rate;
  }

  /**
   * Returns the age of this price data in minutes.
   * 
   * @param now - Current timestamp (defaults to now)
   * @returns Age in minutes
   */
  getAgeMinutes(now: Date = new Date()): number {
    const ageMs = now.getTime() - this.fetchedAt.getTime();
    return Math.floor(ageMs / (60 * 1000));
  }

  /**
   * Checks if this price is for the same token as another price.
   * 
   * @param other - Other price to compare
   * @returns True if both prices are for the same token
   */
  sameTokenAs(other: Price): boolean {
    return this.token.equals(other.token);
  }

  /**
   * Returns a string representation of the price.
   * 
   * @returns Human-readable price string
   */
  toString(): string {
    const tokenStr = this.token.toString();
    const ageMinutes = this.getAgeMinutes();
    return `${tokenStr}: ${this.priceFiat} (${this.source}, ${ageMinutes}m ago)`;
  }
}