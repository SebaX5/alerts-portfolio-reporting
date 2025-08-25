/**
 * Barrel export for domain repository interfaces.
 * 
 * These pure domain ports define contracts for data access without
 * infrastructure dependencies. Implementations are provided by adapters.
 * 
 * Repository Interfaces:
 * - WatchRepository: Threshold-based monitoring subscriptions
 * - SnapshotRepository: Time-series balance observations
 * - AlertRepository: Immutable breach notification records
 * - PriceRepository: Token price caching and historical data
 * 
 * All interfaces use domain entities and value objects exclusively.
 * Cursor-based pagination with stable ordering is used throughout.
 * All timestamps are UTC and operations are designed to be atomic.
 */

// Repository Interfaces
export { WatchRepository } from './WatchRepository';
export { SnapshotRepository } from './SnapshotRepository';
export { AlertRepository } from './AlertRepository';
export { PriceRepository } from './PriceRepository';

// Type Definitions
export type {
  UpsertWatchKey,
  ListOpts,
  UniqueConstraintError
} from './WatchRepository';

export type {
  SnapshotRangeParams
} from './SnapshotRepository';

export type {
  ListAlertOpts
} from './AlertRepository';

export type {
  PriceRangeParams
} from './PriceRepository';