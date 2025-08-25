import { Address } from './Address';
import { ChainId } from './ChainId';

/**
 * Immutable Value Object representing a fungible token (native or ERC-20).
 * Encapsulates token identification and basic metadata for calculations and presentation.
 * 
 * @remarks
 * - Native tokens (ETH, MATIC) don't require contract addresses
 * - ERC-20 tokens require valid contract addresses
 * - Symbol is informational; definitive data should come from chain registries
 * - Decimals are used for balance normalization in BalanceSnapshot
 */
export class Token {
  readonly kind: 'native' | 'erc20';
  readonly symbol: string;
  readonly decimals: number;
  readonly chainId: ChainId;
  readonly address?: Address;

  private constructor(
    kind: 'native' | 'erc20',
    symbol: string,
    decimals: number,
    chainId: ChainId,
    address?: Address
  ) {
    this.kind = kind;
    this.symbol = symbol;
    this.decimals = decimals;
    this.chainId = chainId;
    this.address = address;
  }

  /**
   * Creates a native token instance (e.g., ETH, MATIC).
   * 
   * @param params - Native token parameters
   * @param params.chainId - Chain where the token is native
   * @param params.symbol - Token symbol (defaults based on common chains)
   * @param params.decimals - Token decimals (defaults to 18)
   * @returns New native Token instance
   */
  static native(params: {
    chainId: ChainId;
    symbol?: string;
    decimals?: number;
  }): Token {
    const { chainId, symbol, decimals = 18 } = params;
    
    // Default symbols for common chains
    let defaultSymbol = symbol;
    if (!defaultSymbol) {
      if (chainId.equals(ChainId.create(1))) {
        defaultSymbol = 'ETH';
      } else if (chainId.equals(ChainId.create(137))) {
        defaultSymbol = 'MATIC';
      } else {
        defaultSymbol = 'NATIVE';
      }
    }
    
    Token.validateSymbol(defaultSymbol);
    Token.validateDecimals(decimals);
    
    return new Token('native', defaultSymbol.toUpperCase(), decimals, chainId);
  }

  /**
   * Creates an ERC-20 token instance.
   * 
   * @param params - ERC-20 token parameters
   * @param params.chainId - Chain where the token contract exists
   * @param params.address - Contract address of the token
   * @param params.symbol - Token symbol
   * @param params.decimals - Token decimals
   * @returns New ERC-20 Token instance
   */
  static erc20(params: {
    chainId: ChainId;
    address: Address;
    symbol: string;
    decimals: number;
  }): Token {
    const { chainId, address, symbol, decimals } = params;
    
    Token.validateSymbol(symbol);
    Token.validateDecimals(decimals);
    
    return new Token('erc20', symbol.toUpperCase(), decimals, chainId, address);
  }

  /**
   * Validates token symbol format and length.
   */
  private static validateSymbol(symbol: string): void {
    if (!symbol || symbol.trim().length === 0) {
      throw new Error('Token symbol cannot be empty');
    }
    
    if (symbol.length > 12) {
      throw new Error(`Token symbol too long: ${symbol.length} chars (max 12)`);
    }
  }

  /**
   * Validates token decimals range.
   */
  private static validateDecimals(decimals: number): void {
    if (!Number.isInteger(decimals)) {
      throw new Error(`Decimals must be an integer, got ${decimals}`);
    }
    
    if (decimals < 0 || decimals > 36) {
      throw new Error(`Decimals must be between 0 and 36, got ${decimals}`);
    }
  }

  /**
   * Returns human-readable representation of the token.
   * Format: "SYMBOL (chainId)" for native, "SYMBOL@0xABC... (chainId)" for ERC-20
   * 
   * @returns Human-readable token string
   */
  toString(): string {
    const chainStr = `(${this.chainId.toNumber()})`;
    
    if (this.kind === 'native') {
      return `${this.symbol} ${chainStr}`;
    }
    
    const shortAddress = this.address!.toString().slice(0, 8) + '...';
    return `${this.symbol}@${shortAddress} ${chainStr}`;
  }

  /**
   * Checks equality with another Token instance.
   * Equality is based on chainId and either native kind or contract address.
   * 
   * @param other - Token to compare with
   * @returns True if tokens represent the same asset
   */
  equals(other: Token): boolean {
    if (!this.chainId.equals(other.chainId)) {
      return false;
    }
    
    if (this.kind !== other.kind) {
      return false;
    }
    
    if (this.kind === 'native') {
      return true; // Same chain, both native
    }
    
    // Both ERC-20, compare addresses
    return this.address!.equals(other.address!);
  }

  /**
   * Checks if this is a native token.
   * 
   * @returns True if token is native to its chain
   */
  isNative(): boolean {
    return this.kind === 'native';
  }

  /**
   * Returns canonical key for hashing/lookup operations.
   * Format: "native:<chainId>" or "erc20:<chainId>:<address-checksum>"
   * 
   * @returns Canonical token key for use in maps/caches
   */
  toKey(): string {
    if (this.kind === 'native') {
      return `native:${this.chainId.toKey()}`;
    }
    
    return `erc20:${this.chainId.toKey()}:${this.address!.toKey()}`;
  }
}