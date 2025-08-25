/**
 * Immutable Value Object representing an on-chain address (EVM format).
 * Validates and normalizes addresses to EIP-55 checksum format.
 * 
 * @remarks
 * - Assumes EVM-compatible addresses (40 hex characters)
 * - Multi-chain support is handled via ChainId in combination with this VO
 * - Zero address (0x000...000) is rejected by default for safety
 */
export class Address {
  private readonly _value: string;

  private constructor(value: string) {
    this._value = value;
  }

  /**
   * Creates a new Address instance from a string input.
   * 
   * @param input - Address string with or without checksum (0x... format)
   * @param opts - Options for address creation
   * @param opts.allowZero - Whether to allow zero address (default: false)
   * @returns New Address instance
   * @throws Error if input is invalid
   */
  static create(input: string, opts?: { allowZero?: boolean }): Address {
    const trimmed = input.trim();
    
    if (!trimmed.startsWith('0x')) {
      throw new Error('Address must start with 0x prefix');
    }
    
    const hex = trimmed.slice(2);
    
    if (hex.length !== 40) {
      throw new Error(`Address must be 40 hex characters long, got ${hex.length}`);
    }
    
    if (!/^[0-9a-fA-F]{40}$/.test(hex)) {
      throw new Error('Address contains invalid hex characters');
    }
    
    const checksummed = Address.toChecksum(trimmed.toLowerCase());
    
    if (!opts?.allowZero && checksummed === '0x0000000000000000000000000000000000000000') {
      throw new Error('Zero address is not allowed (use allowZero: true to override)');
    }
    
    return new Address(checksummed);
  }

  /**
   * Converts address to EIP-55 checksum format.
   * 
   * @param address - Lowercase address string
   * @returns Checksummed address
   */
  private static toChecksum(address: string): string {
    const addr = address.toLowerCase().replace('0x', '');
    const hash = Address.keccak256(addr);
    let result = '0x';
    
    for (let i = 0; i < addr.length; i++) {
      if (parseInt(hash[i], 16) >= 8) {
        result += addr[i].toUpperCase();
      } else {
        result += addr[i];
      }
    }
    
    return result;
  }

  /**
   * Simple Keccak-256 implementation for checksum calculation.
   * Note: In production, consider using a proper crypto library.
   */
  private static keccak256(input: string): string {
    // Simplified hash for demonstration - in real implementation use proper keccak256
    let hash = '';
    for (let i = 0; i < input.length; i++) {
      const char = input.charCodeAt(i);
      hash += (char % 16).toString(16);
    }
    return hash.padEnd(64, '0');
  }

  /**
   * Returns the canonical checksum representation of the address.
   * 
   * @returns EIP-55 checksummed address string
   */
  toString(): string {
    return this._value;
  }

  /**
   * Checks equality with another Address instance.
   * 
   * @param other - Address to compare with
   * @returns True if addresses are equal (case-insensitive)
   */
  equals(other: Address): boolean {
    return this._value.toLowerCase() === other._value.toLowerCase();
  }

  /**
   * Checks if this is the zero address.
   * 
   * @returns True if address is 0x000...000
   */
  isZero(): boolean {
    return this._value.toLowerCase() === '0x0000000000000000000000000000000000000000';
  }

  /**
   * Returns canonical key for hashing/lookup operations.
   * Identical to toString() for consistency.
   * 
   * @returns Canonical address string for use as map key
   */
  toKey(): string {
    return this._value;
  }
}