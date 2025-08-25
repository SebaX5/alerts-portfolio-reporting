import { BalanceSnapshot } from '../entities/BalanceSnapshot';
import { Address } from '../value-objects/Address';
import { ChainId } from '../value-objects/ChainId';
import { Token } from '../value-objects/Token';

/**
 * Repository interface for BalanceSnapshot time series data.
 * Handles bulk operations and temporal queries for balance observations.
 * 
 * @remarks
 * - Optimized for time-series data with (address, chainId, token, observedAt) indexing
 * - Stable ordering by (observedAt ASC/DESC, id ASC) for consistent results
 * - No deduplication at domain level - adapters may implement upsert logic
 * - All dates are in UTC timezone
 */
export interface SnapshotRepository {
  /**
   * Atomically inserts multiple balance snapshots.
   * Empty arrays are treated as no-op.
   * 
   * @param snapshots - Array of snapshots to insert
   * @returns Promise resolving when all snapshots are persisted
   * @throws Error if any snapshot is invalid or operation fails
   */
  insertMany(snapshots: BalanceSnapshot[]): Promise<void>;

  /**
   * Finds the latest snapshot for each token/chain combination for an address.
   * Returns most recent snapshot per unique (chainId, token) pair.
   * 
   * @param address - Target address
   * @param opts - Optional filters for chainId and specific tokens
   * @returns Promise resolving to array of latest snapshots
   */
  findLatestByAddress(address: Address, opts?: {
    chainId?: ChainId;
    tokens?: Token[];
  }): Promise<BalanceSnapshot[]>;

  /**
   * Finds snapshots within a time range with optional filters.
   * Results ordered by observedAt (ASC/DESC) then by id (ASC).
   * 
   * @param params - Query parameters with address and optional filters
   * @returns Promise resolving to array of matching snapshots
   */
  findRange(params: SnapshotRangeParams): Promise<BalanceSnapshot[]>;

  /**
   * Finds the snapshot immediately preceding the given snapshot.
   * Used for calculating deltas between observations.
   * 
   * @param snapshot - Reference snapshot
   * @returns Promise resolving to previous snapshot or null if none exists
   */
  findPreviousSnapshotOf(snapshot: BalanceSnapshot): Promise<BalanceSnapshot | null>;

  /**
   * Retrieves the latest snapshot for each specified key.
   * Returns a map with canonical token keys to their latest snapshots.
   * 
   * @param address - Target address
   * @param keys - Array of chainId/token combinations to query
   * @returns Promise resolving to map of token.toKey() -> BalanceSnapshot
   */
  getLastByKeyMap(address: Address, keys: {
    chainId: ChainId;
    token: Token;
  }[]): Promise<Map<string, BalanceSnapshot>>;
}

/**
 * Parameters for range-based snapshot queries.
 */
export type SnapshotRangeParams = {
  /** Target address (required) */
  address: Address;
  /** Optional chain filter */
  chainId?: ChainId;
  /** Optional token filter */
  token?: Token;
  /** Start date (inclusive, UTC) */
  from?: Date;
  /** End date (inclusive, UTC) */
  to?: Date;
  /** Maximum results to return */
  limit?: number;
  /** Sort order by observedAt */
  order?: 'asc' | 'desc';
};