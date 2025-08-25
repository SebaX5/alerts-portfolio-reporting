/**
 * Barrel export for domain value objects.
 * 
 * These immutable value objects provide type-safe representations of:
 * - Address: EVM-compatible addresses with EIP-55 checksum validation
 * - ChainId: Blockchain network identifiers
 * - Token: Native and ERC-20 token representations
 */
export { Address } from './Address';
export { ChainId } from './ChainId';
export { Token } from './Token';