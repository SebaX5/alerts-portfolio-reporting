/**
 * Domain entity representing a sent alert notification for a threshold breach.
 * Records the details of alert delivery including channels used and breach information.
 * 
 * @remarks
 * - Immutable record of alert delivery
 * - sentChannels tracks which notification methods were actually used
 * - message contains the formatted alert text (length validated)
 * - sentAt should not be in the future (configurable for scheduled alerts)
 */
export class Alert {
  readonly id?: string;
  readonly watchId: string;
  readonly breachType: 'GT' | 'LT';
  readonly currentValue: number;
  readonly thresholdValue: number;
  readonly sentChannels: {
    readonly email?: boolean;
    readonly telegram?: boolean;
  };
  readonly message: string;
  readonly sentAt: Date;

  private constructor(props: {
    id?: string;
    watchId: string;
    breachType: 'GT' | 'LT';
    currentValue: number;
    thresholdValue: number;
    sentChannels: { email?: boolean; telegram?: boolean };
    message: string;
    sentAt: Date;
  }) {
    this.id = props.id;
    this.watchId = props.watchId;
    this.breachType = props.breachType;
    this.currentValue = props.currentValue;
    this.thresholdValue = props.thresholdValue;
    this.sentChannels = { ...props.sentChannels };
    this.message = props.message;
    this.sentAt = props.sentAt;
  }

  /**
   * Creates an Alert from a threshold breach with validation.
   * 
   * @param props - Alert properties
   * @returns New Alert instance
   * @throws Error if validation fails
   */
  static create(props: {
    id?: string;
    watchId: string;
    breachType: 'GT' | 'LT';
    currentValue: number;
    thresholdValue: number;
    sentChannels: { email?: boolean; telegram?: boolean };
    message: string;
    sentAt?: Date;
  }): Alert {
    const {
      id,
      watchId,
      breachType,
      currentValue,
      thresholdValue,
      sentChannels,
      message,
      sentAt = new Date()
    } = props;

    // Validate watch ID
    if (!watchId || watchId.trim().length === 0) {
      throw new Error('Watch ID cannot be empty');
    }

    // Validate breach type
    if (!['GT', 'LT'].includes(breachType)) {
      throw new Error(`Invalid breach type: ${breachType}. Must be 'GT' or 'LT'`);
    }

    // Validate values
    if (currentValue < 0) {
      throw new Error(`Current value cannot be negative: ${currentValue}`);
    }

    if (thresholdValue < 0) {
      throw new Error(`Threshold value cannot be negative: ${thresholdValue}`);
    }

    // Validate message
    if (!message || message.trim().length === 0) {
      throw new Error('Alert message cannot be empty');
    }

    if (message.length > 1000) {
      throw new Error(`Alert message too long: ${message.length} chars (max 1000)`);
    }

    // Validate sent date (not in future)
    const now = new Date();
    if (sentAt > now) {
      throw new Error(`Alert sent date cannot be in the future: ${sentAt.toISOString()}`);
    }

    // Validate at least one channel was used
    const hasChannel = sentChannels.email || sentChannels.telegram;
    if (!hasChannel) {
      throw new Error('At least one notification channel must be marked as sent');
    }

    return new Alert({
      id,
      watchId: watchId.trim(),
      breachType,
      currentValue,
      thresholdValue,
      sentChannels: { ...sentChannels },
      message: message.trim(),
      sentAt
    });
  }

  /**
   * Factory method to create Alert from a Watch breach.
   * 
   * @param watch - The watch that triggered the alert
   * @param currentValue - Current value that breached threshold
   * @param channelsUsed - Channels that were successfully used for notification
   * @param message - Alert message content
   * @returns New Alert instance
   */
  static fromBreach(
    watch: { id?: string; threshold: { type: 'GT' | 'LT'; value: number } },
    currentValue: number,
    channelsUsed: { email?: boolean; telegram?: boolean },
    message: string
  ): Alert {
    if (!watch.id) {
      throw new Error('Watch must have an ID to create alert');
    }

    return Alert.create({
      watchId: watch.id,
      breachType: watch.threshold.type,
      currentValue,
      thresholdValue: watch.threshold.value,
      sentChannels: channelsUsed,
      message
    });
  }

  /**
   * Checks if the alert was sent to the specified channel.
   * 
   * @param channel - Notification channel to check
   * @returns True if alert was sent via this channel
   */
  wasSentTo(channel: 'email' | 'telegram'): boolean {
    switch (channel) {
      case 'email':
        return !!this.sentChannels.email;
      case 'telegram':
        return !!this.sentChannels.telegram;
      default:
        return false;
    }
  }

  /**
   * Returns a summary object with key alert information for logging/reporting.
   * 
   * @returns Alert summary object
   */
  summary(): {
    watchId: string;
    breachType: string;
    currentValue: number;
    thresholdValue: number;
    channels: string[];
    sentAt: string;
  } {
    const channels: string[] = [];
    if (this.sentChannels.email) channels.push('email');
    if (this.sentChannels.telegram) channels.push('telegram');

    return {
      watchId: this.watchId,
      breachType: this.breachType,
      currentValue: this.currentValue,
      thresholdValue: this.thresholdValue,
      channels,
      sentAt: this.sentAt.toISOString()
    };
  }
}