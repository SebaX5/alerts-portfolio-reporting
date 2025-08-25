import { Address } from '../value-objects/Address';
import { ChainId } from '../value-objects/ChainId';
import { Token } from '../value-objects/Token';

/**
 * Domain entity representing a point-in-time balance observation with fiat valuation.
 * Captures balance data for a specific (address, chainId, token) combination at a given moment.
 * 
 * @remarks
 * - balanceRaw is stored in token's smallest units (wei for ETH, etc.)
 * - balanceDecimal is human-readable representation derived from balanceRaw + decimals
 * - priceFiat is expected to be in the configured base fiat currency (e.g., EUR)
 * - valuationFiat = balanceDecimal * priceFiat with documented rounding rules
 * - blockNumber may be null for off-chain or aggregated observations
 */
export class BalanceSnapshot {
  readonly id?: string;
  readonly address: Address;
  readonly chainId: ChainId;
  readonly token: Token;
  readonly balanceRaw: bigint;
  readonly decimals: number;
  readonly balanceDecimal: string;
  readonly priceFiat: number;
  readonly valuationFiat: number;
  readonly blockNumber: number | null;
  readonly observedAt: Date;

  private constructor(props: {
    id?: string;
    address: Address;
    chainId: ChainId;
    token: Token;
    balanceRaw: bigint;
    decimals: number;
    balanceDecimal: string;
    priceFiat: number;
    valuationFiat: number;
    blockNumber: number | null;
    observedAt: Date;
  }) {
    this.id = props.id;
    this.address = props.address;
    this.chainId = props.chainId;
    this.token = props.token;
    this.balanceRaw = props.balanceRaw;
    this.decimals = props.decimals;
    this.balanceDecimal = props.balanceDecimal;
    this.priceFiat = props.priceFiat;
    this.valuationFiat = props.valuationFiat;
    this.blockNumber = props.blockNumber;
    this.observedAt = props.observedAt;
  }

  /**
   * Creates a BalanceSnapshot from observation data with validation and derived calculations.
   * 
   * @param props - Observation properties
   * @returns New BalanceSnapshot instance
   * @throws Error if validation fails
   */
  static fromObservation(props: {
    id?: string;
    address: Address;
    chainId: ChainId;
    token: Token;
    balanceRaw: bigint;
    priceFiat: number;
    blockNumber?: number | null;
    observedAt?: Date;
  }): BalanceSnapshot {
    const {
      id,
      address,
      chainId,
      token,
      balanceRaw,
      priceFiat,
      blockNumber = null,
      observedAt = new Date()
    } = props;

    // Validate inputs
    if (balanceRaw < 0n) {
      throw new Error(`Balance cannot be negative: ${balanceRaw}`);
    }

    if (priceFiat < 0) {
      throw new Error(`Price cannot be negative: ${priceFiat}`);
    }

    const decimals = token.decimals;
    if (decimals < 0 || decimals > 36) {
      throw new Error(`Invalid decimals: ${decimals}. Must be between 0 and 36`);
    }

    if (blockNumber !== null && (!Number.isInteger(blockNumber) || blockNumber < 0)) {
      throw new Error(`Block number must be a non-negative integer or null, got ${blockNumber}`);
    }

    // Calculate derived fields
    const balanceDecimal = BalanceSnapshot.formatBalance(balanceRaw, decimals);
    const balanceDecimalNum = parseFloat(balanceDecimal);
    const valuationFiat = BalanceSnapshot.roundToTwoDecimals(balanceDecimalNum * priceFiat);

    return new BalanceSnapshot({
      id,
      address,
      chainId,
      token,
      balanceRaw,
      decimals,
      balanceDecimal,
      priceFiat,
      valuationFiat,
      blockNumber,
      observedAt
    });
  }

  /**
   * Formats raw balance to decimal string representation.
   * 
   * @param balanceRaw - Raw balance in smallest units
   * @param decimals - Number of decimal places
   * @returns Formatted balance string
   */
  private static formatBalance(balanceRaw: bigint, decimals: number): string {
    if (decimals === 0) {
      return balanceRaw.toString();
    }

    const divisor = 10n ** BigInt(decimals);
    const wholePart = balanceRaw / divisor;
    const fractionalPart = balanceRaw % divisor;

    if (fractionalPart === 0n) {
      return wholePart.toString();
    }

    const fractionalStr = fractionalPart.toString().padStart(decimals, '0');
    const trimmedFractional = fractionalStr.replace(/0+$/, '');
    
    return `${wholePart}.${trimmedFractional}`;
  }

  /**
   * Rounds number to two decimal places for fiat calculations.
   * 
   * @param value - Value to round
   * @returns Rounded value
   */
  private static roundToTwoDecimals(value: number): number {
    return Math.round(value * 100) / 100;
  }

  /**
   * Returns the fiat valuation of this balance snapshot.
   * 
   * @returns Valuation in fiat currency
   */
  value(): number {
    return this.valuationFiat;
  }

  /**
   * Calculates the difference in fiat valuation compared to a previous snapshot.
   * 
   * @param prev - Previous balance snapshot (null if this is the first)
   * @returns Valuation difference (positive = increase, negative = decrease)
   */
  deltaValue(prev: BalanceSnapshot | null): number {
    if (!prev) {
      return 0;
    }
    
    return this.valuationFiat - prev.valuationFiat;
  }

  /**
   * Checks if this snapshot represents the same asset as another snapshot.
   * Compares address, chainId, and token for equality.
   * 
   * @param other - Other balance snapshot
   * @returns True if they represent the same asset
   */
  sameKeyAs(other: BalanceSnapshot): boolean {
    return (
      this.address.equals(other.address) &&
      this.chainId.equals(other.chainId) &&
      this.token.equals(other.token)
    );
  }
}