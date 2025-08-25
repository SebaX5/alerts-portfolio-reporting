import { Watch } from '../entities/Watch';
import { Address } from '../value-objects/Address';
import { ChainId } from '../value-objects/ChainId';
import { Token } from '../value-objects/Token';

/**
 * Repository interface for managing Watch subscriptions.
 * Handles CRUD operations and queries for threshold-based monitoring subscriptions.
 * 
 * @remarks
 * - All operations are atomic and consistent
 * - Unique constraint on (address, chainId, token) when isActive=true
 * - Cursor-based pagination ordered by (createdAt, id)
 * - All dates are in UTC timezone
 */
export interface WatchRepository {
  /**
   * Persists a new watch and returns it with assigned ID.
   * 
   * @param watch - Watch entity to persist
   * @returns Promise resolving to persisted watch with ID
   * @throws UniqueConstraintError if active watch exists for same key
   */
  create(watch: Watch): Promise<Watch>;

  /**
   * Creates or updates a watch by logical key (address + chainId + token).
   * Idempotent operation - multiple calls with same data have same effect.
   * 
   * @param key - Logical key identifying the watch
   * @param watchData - Watch data to create/update
   * @returns Promise resolving to created or updated watch
   */
  upsertByKey(key: UpsertWatchKey, watchData: Omit<Watch, 'id' | 'address' | 'chainId' | 'token'>): Promise<Watch>;

  /**
   * Finds a watch by its unique identifier.
   * 
   * @param id - Watch identifier
   * @returns Promise resolving to watch or null if not found
   */
  findById(id: string): Promise<Watch | null>;

  /**
   * Finds all active watches for a specific address with optional filters.
   * 
   * @param address - Target address
   * @param opts - Optional filters for chainId and token
   * @returns Promise resolving to array of matching active watches
   */
  findActiveByAddress(address: Address, opts?: {
    chainId?: ChainId;
    token?: Token;
  }): Promise<Watch[]>;

  /**
   * Lists active watches with cursor-based pagination.
   * Results are ordered by (createdAt ASC, id ASC) for stable pagination.
   * 
   * @param opts - Pagination options
   * @returns Promise resolving to paginated results with optional next cursor
   */
  listActive(opts?: ListOpts): Promise<{
    items: Watch[];
    nextCursor?: string;
  }>;

  /**
   * Deactivates a watch by setting isActive to false.
   * Idempotent operation - no error if already inactive.
   * 
   * @param id - Watch identifier
   * @throws Error if watch not found
   */
  deactivate(id: string): Promise<void>;

  /**
   * Permanently removes a watch from storage.
   * 
   * @param id - Watch identifier
   * @throws Error if watch not found
   */
  remove(id: string): Promise<void>;
}

/**
 * Logical key for identifying watches by business criteria.
 */
export type UpsertWatchKey = {
  address: Address;
  chainId: ChainId;
  token: Token;
};

/**
 * Options for paginated list operations.
 */
export type ListOpts = {
  /** Maximum number of items to return (default: implementation-defined) */
  limit?: number;
  /** Opaque cursor for pagination (format: implementation-defined) */
  cursor?: string;
};

/**
 * Domain error for unique constraint violations.
 */
export class UniqueConstraintError extends Error {
  constructor(message: string, public readonly constraint: string) {
    super(message);
    this.name = 'UniqueConstraintError';
  }
}