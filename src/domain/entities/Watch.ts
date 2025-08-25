import { Address } from '../value-objects/Address';
import { ChainId } from '../value-objects/ChainId';
import { Token } from '../value-objects/Token';

/**
 * Domain entity representing a monitoring subscription for threshold-based alerts.
 * Encapsulates the business logic for alert conditions, notification channels, and cooldown periods.
 * 
 * @remarks
 * - Immutable by design; state changes return new instances
 * - Threshold values are interpreted in fiat currency or token units (documented per use case)
 * - Watches without notification channels can exist but won't trigger alerts
 * - Cooldown prevents alert spam by enforcing minimum time between notifications
 */
export class Watch {
  readonly id?: string;
  readonly address: Address;
  readonly chainId: ChainId;
  readonly token: Token;
  readonly threshold: {
    readonly type: 'GT' | 'LT';
    readonly value: number;
  };
  readonly notify: {
    readonly email?: string;
    readonly telegramChatId?: string;
  };
  readonly cooldownMinutes: number;
  readonly isActive: boolean;
  readonly createdAt: Date;

  private constructor(props: {
    id?: string;
    address: Address;
    chainId: ChainId;
    token: Token;
    threshold: { type: 'GT' | 'LT'; value: number };
    notify: { email?: string; telegramChatId?: string };
    cooldownMinutes: number;
    isActive: boolean;
    createdAt: Date;
  }) {
    this.id = props.id;
    this.address = props.address;
    this.chainId = props.chainId;
    this.token = props.token;
    this.threshold = props.threshold;
    this.notify = props.notify;
    this.cooldownMinutes = props.cooldownMinutes;
    this.isActive = props.isActive;
    this.createdAt = props.createdAt;
  }

  /**
   * Creates a new Watch instance with validation.
   * 
   * @param props - Watch properties
   * @returns New Watch instance
   * @throws Error if validation fails
   */
  static create(props: {
    id?: string;
    address: Address;
    chainId: ChainId;
    token: Token;
    threshold: { type: 'GT' | 'LT'; value: number };
    notify?: { email?: string; telegramChatId?: string };
    cooldownMinutes?: number;
    isActive?: boolean;
    createdAt?: Date;
  }): Watch {
    const {
      id,
      address,
      chainId,
      token,
      threshold,
      notify = {},
      cooldownMinutes = 0,
      isActive = true,
      createdAt = new Date()
    } = props;

    // Validate threshold value
    if (threshold.value <= 0) {
      throw new Error(`Threshold value must be positive, got ${threshold.value}`);
    }

    // Validate threshold type
    if (!['GT', 'LT'].includes(threshold.type)) {
      throw new Error(`Invalid threshold type: ${threshold.type}. Must be 'GT' or 'LT'`);
    }

    // Validate cooldown
    if (!Number.isInteger(cooldownMinutes) || cooldownMinutes < 0) {
      throw new Error(`Cooldown minutes must be a non-negative integer, got ${cooldownMinutes}`);
    }

    // Validate notification channels (basic email format)
    if (notify.email && !Watch.isValidEmail(notify.email)) {
      throw new Error(`Invalid email format: ${notify.email}`);
    }

    return new Watch({
      id,
      address,
      chainId,
      token,
      threshold: { type: threshold.type, value: threshold.value },
      notify: { ...notify },
      cooldownMinutes,
      isActive,
      createdAt
    });
  }

  /**
   * Basic email validation.
   */
  private static isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  /**
   * Returns a new Watch instance with active status set to true.
   * 
   * @returns New activated Watch instance
   */
  activate(): Watch {
    if (this.isActive) {
      return this;
    }
    
    return new Watch({
      ...this,
      isActive: true
    });
  }

  /**
   * Returns a new Watch instance with active status set to false.
   * 
   * @returns New deactivated Watch instance
   */
  deactivate(): Watch {
    if (!this.isActive) {
      return this;
    }
    
    return new Watch({
      ...this,
      isActive: false
    });
  }

  /**
   * Checks if the watch wants notifications via the specified channel.
   * 
   * @param channel - Notification channel to check
   * @returns True if channel is configured
   */
  wantsChannel(channel: 'email' | 'telegram'): boolean {
    switch (channel) {
      case 'email':
        return !!this.notify.email;
      case 'telegram':
        return !!this.notify.telegramChatId;
      default:
        return false;
    }
  }

  /**
   * Evaluates if the current value breaches the configured threshold.
   * 
   * @param currentValue - Current value to evaluate
   * @returns True if threshold is breached
   */
  isBreach(currentValue: number): boolean {
    switch (this.threshold.type) {
      case 'GT':
        return currentValue > this.threshold.value;
      case 'LT':
        return currentValue < this.threshold.value;
      default:
        return false;
    }
  }

  /**
   * Calculates the next available time for sending an alert based on cooldown.
   * 
   * @param lastAlertAt - Timestamp of last alert sent (null if never sent)
   * @returns Next available alert timestamp
   */
  nextAvailableAlertAt(lastAlertAt: Date | null): Date {
    if (!lastAlertAt) {
      return new Date(); // Can send immediately if never sent
    }
    
    const cooldownMs = this.cooldownMinutes * 60 * 1000;
    return new Date(lastAlertAt.getTime() + cooldownMs);
  }

  /**
   * Checks if an alert can be sent now based on cooldown period.
   * 
   * @param lastAlertAt - Timestamp of last alert sent (null if never sent)
   * @param now - Current timestamp (defaults to now)
   * @returns True if alert can be sent
   */
  canSendAlert(lastAlertAt: Date | null, now: Date = new Date()): boolean {
    const nextAvailable = this.nextAvailableAlertAt(lastAlertAt);
    return now >= nextAvailable;
  }
}