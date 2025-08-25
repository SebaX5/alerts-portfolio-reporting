import { Alert } from '../entities/Alert';
import { Address } from '../value-objects/Address';
import { ChainId } from '../value-objects/ChainId';
import { Token } from '../value-objects/Token';

/**
 * Repository interface for Alert audit and cooldown management.
 * Handles immutable alert records for threshold breach notifications.
 * 
 * @remarks
 * - Alerts are immutable - only insert operations supported
 * - Cursor-based pagination ordered by (sentAt DESC, id ASC)
 * - Optimized for cooldown queries (latest alert per watch)
 * - All dates are in UTC timezone
 */
export interface AlertRepository {
  /**
   * Persists a new alert and returns it with assigned ID.
   * 
   * @param alert - Alert entity to persist
   * @returns Promise resolving to persisted alert with ID
   */
  create(alert: Alert): Promise<Alert>;

  /**
   * Finds the most recent alert for a specific watch.
   * Used for cooldown period calculations.
   * 
   * @param watchId - Watch identifier
   * @returns Promise resolving to latest alert or null if none exists
   */
  findLastByWatch(watchId: string): Promise<Alert | null>;

  /**
   * Lists alerts for an address with optional filters and pagination.
   * Results ordered by (sentAt DESC, id ASC) for consistent pagination.
   * 
   * @param address - Target address
   * @param opts - Optional filters and pagination options
   * @returns Promise resolving to paginated alert results
   */
  listByAddress(address: Address, opts?: ListAlertOpts): Promise<{
    items: Alert[];
    nextCursor?: string;
  }>;
}

/**
 * Options for listing alerts with filters and pagination.
 */
export type ListAlertOpts = {
  /** Optional chain filter */
  chainId?: ChainId;
  /** Optional token filter */
  token?: Token;
  /** Start date filter (inclusive, UTC) */
  from?: Date;
  /** End date filter (inclusive, UTC) */
  to?: Date;
  /** Maximum results to return */
  limit?: number;
  /** Opaque cursor for pagination */
  cursor?: string;
};