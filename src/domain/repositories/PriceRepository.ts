import { Price } from '../entities/Price';
import { Token } from '../value-objects/Token';
import { ChainId } from '../value-objects/ChainId';

/**
 * Repository interface for price data caching and historical queries.
 * Handles fiat price storage with TTL-based freshness and multi-source support.
 * 
 * @remarks
 * - Supports both global token pricing and chain-specific pricing
 * - TTL recommendations: 1-5 minutes for active trading, 15+ for stable assets
 * - No automatic cleanup - adapters handle TTL policy
 * - All dates are in UTC timezone
 */
export interface PriceRepository {
  /**
   * Persists or updates a price record.
   * May upsert based on (token, chainId, source, fetchedAt) depending on adapter.
   * 
   * @param price - Price entity to save
   * @returns Promise resolving to saved price with ID
   */
  save(price: Price): Promise<Price>;

  /**
   * Finds the most recent price for a token.
   * Searches by token and optional chainId, with quote currency preference.
   * 
   * @param token - Target token
   * @param chainId - Optional chain identifier (null for global pricing)
   * @param quote - Optional quote currency filter (e.g., 'USD', 'EUR')
   * @returns Promise resolving to latest price or null if not found
   */
  findLatest(token: Token, chainId?: ChainId, quote?: string): Promise<Price | null>;

  /**
   * Finds price records within a time range.
   * Results ordered by fetchedAt (ASC/DESC) then by id (ASC).
   * 
   * @param params - Query parameters with token and optional filters
   * @returns Promise resolving to array of matching prices
   */
  findInRange(params: PriceRangeParams): Promise<Price[]>;
}

/**
 * Parameters for range-based price queries.
 */
export type PriceRangeParams = {
  /** Target token (required) */
  token: Token;
  /** Optional chain filter */
  chainId?: ChainId;
  /** Start date (inclusive, UTC) */
  from?: Date;
  /** End date (inclusive, UTC) */
  to?: Date;
  /** Maximum results to return */
  limit?: number;
  /** Sort order by fetchedAt */
  order?: 'asc' | 'desc';
};