/**
 * Immutable Value Object representing a blockchain chain identifier.
 * Currently supports EVM chainId (numeric), extensible for CAIP-2 in the future.
 * 
 * @remarks
 * - Future versions may support CAIP-2 format (namespace:reference)
 * - Currently limited to positive integers for EVM compatibility
 */
export class ChainId {
  private readonly _value: number;

  private constructor(value: number) {
    this._value = value;
  }

  /**
   * Creates a new ChainId instance from numeric or string input.
   * 
   * @param input - Chain ID as number or string
   * @returns New ChainId instance
   * @throws Error if input is invalid
   */
  static create(input: number | string): ChainId {
    const num = typeof input === 'string' ? parseInt(input, 10) : input;
    
    if (isNaN(num)) {
      throw new Error(`Invalid chain ID: ${input} is not a valid number`);
    }
    
    if (!Number.isInteger(num)) {
      throw new Error(`Chain ID must be an integer, got ${num}`);
    }
    
    if (num <= 0) {
      throw new Error(`Chain ID must be positive, got ${num}`);
    }
    
    return new ChainId(num);
  }

  /**
   * Returns the numeric value of the chain ID.
   * 
   * @returns Chain ID as number
   */
  toNumber(): number {
    return this._value;
  }

  /**
   * Returns the numeric value for primitive conversion.
   * Enables direct numeric comparisons.
   * 
   * @returns Chain ID as number
   */
  valueOf(): number {
    return this._value;
  }

  /**
   * Checks equality with another ChainId instance.
   * 
   * @param other - ChainId to compare with
   * @returns True if chain IDs are equal
   */
  equals(other: ChainId): boolean {
    return this._value === other._value;
  }

  /**
   * Checks if this is Ethereum mainnet (chain ID 1).
   * Simple criterion for common use case.
   * 
   * @returns True if chain ID is 1 (Ethereum mainnet)
   */
  isMainnet(): boolean {
    return this._value === 1;
  }

  /**
   * Returns canonical key for hashing/lookup operations.
   * 
   * @returns String representation of chain ID
   */
  toKey(): string {
    return String(this._value);
  }

  /**
   * Returns string representation of the chain ID.
   * 
   * @returns Chain ID as string
   */
  toString(): string {
    return String(this._value);
  }
}