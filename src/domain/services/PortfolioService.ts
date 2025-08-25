import { Address, ChainId, Token } from '../value-objects';
import { BalanceSnapshot } from '../entities';
import { SnapshotRepository, PriceRepository } from '../repositories';

/**
 * Posición individual en el portfolio
 */
export interface Position {
  /** ID de la cadena blockchain */
  chainId: number;
  /** Token de la posición */
  token: Token;
  /** Balance en formato decimal legible */
  balanceDecimal: string;
  /** Precio fiat por unidad del token */
  priceFiat: number;
  /** Valor total fiat de la posición (redondeado a 2 decimales) */
  valueFiat: number;
}

/**
 * Totales agregados del portfolio
 */
export interface PortfolioTotals {
  /** Valor total del portfolio en la divisa quote */
  value: number;
}

/**
 * Resultado completo del portfolio
 */
export interface PortfolioResult {
  /** Dirección del portfolio */
  address: string;
  /** Divisa de cotización utilizada */
  quote: string;
  /** Lista de posiciones ordenadas por valor descendente */
  positions: Position[];
  /** Totales agregados */
  totals: PortfolioTotals;
  /** Timestamp UTC de generación del reporte */
  generatedAt: Date;
}

/**
 * Parámetros para obtener el portfolio
 */
export interface GetPortfolioParams {
  /** Dirección a consultar */
  address: Address;
  /** Filtrar por cadena específica (opcional) */
  chainId?: ChainId;
  /** Filtrar por tokens específicos (opcional) */
  tokens?: Token[];
  /** Divisa de cotización (por defecto BASE_FIAT del config) */
  quote?: string;
}

/**
 * Servicio de dominio para agregación de posiciones y totales del portfolio.
 * 
 * Construye el portfolio de una dirección en una divisa base a partir de los
 * últimos snapshots por token/cadena, aplicando reglas de negocio para
 * agregación, ordenamiento y precisión.
 */
export class PortfolioService {
  private readonly snapshotRepository: SnapshotRepository;
  private readonly priceRepository?: PriceRepository;
  private readonly baseFiat: string;

  /**
   * Crea una nueva instancia del servicio de portfolio.
   * 
   * @param snapshotRepository - Repositorio para acceder a snapshots de balance
   * @param baseFiat - Divisa base por defecto (ej: 'USD')
   * @param priceRepository - Repositorio opcional para conversión de divisas
   */
  constructor(
    snapshotRepository: SnapshotRepository,
    baseFiat: string = 'USD',
    priceRepository?: PriceRepository
  ) {
    this.snapshotRepository = snapshotRepository;
    this.priceRepository = priceRepository;
    this.baseFiat = baseFiat;
  }

  /**
   * Obtiene el portfolio agregado para una dirección.
   * 
   * Reglas de negocio aplicadas:
   * - Toma el snapshot más reciente por (chainId, token)
   * - valueFiat = balanceDecimal * priceFiat (redondeado a 2 decimales)
   * - Ordena posiciones por valueFiat desc, empates por token.symbol
   * - Si no hay snapshots, retorna positions vacías y totals.value = 0
   * - Todas las fechas en UTC
   * 
   * @param params - Parámetros de consulta del portfolio
   * @returns Promise con el resultado del portfolio
   * @throws Error si los parámetros son inválidos
   */
  async getPortfolio(params: GetPortfolioParams): Promise<PortfolioResult> {
    this.validateParams(params);

    const quote = params.quote || this.baseFiat;
    const generatedAt = new Date();

    try {
      // Obtener últimos snapshots filtrados
      const snapshots = await this.snapshotRepository.findLatestByAddress(
        params.address,
        {
          chainId: params.chainId,
          tokens: params.tokens,
          limit: 1000 // Límite razonable para evitar sobrecarga
        }
      );

      if (snapshots.length === 0) {
        return {
          address: params.address.value,
          quote,
          positions: [],
          totals: { value: 0 },
          generatedAt
        };
      }

      // Convertir snapshots a posiciones
      const positions = await this.buildPositions(snapshots, quote);

      // Ordenar por valor descendente, empates por símbolo
      positions.sort((a, b) => {
        if (b.valueFiat !== a.valueFiat) {
          return b.valueFiat - a.valueFiat;
        }
        return a.token.symbol.localeCompare(b.token.symbol);
      });

      // Calcular totales
      const totalValue = this.roundToTwoDecimals(
        positions.reduce((sum, pos) => sum + pos.valueFiat, 0)
      );

      return {
        address: params.address.value,
        quote,
        positions,
        totals: { value: totalValue },
        generatedAt
      };
    } catch (error) {
      throw new Error(`Error al construir portfolio: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    }
  }

  /**
   * Valida los parámetros de entrada.
   * 
   * @private
   * @param params - Parámetros a validar
   * @throws Error si algún parámetro es inválido
   */
  private validateParams(params: GetPortfolioParams): void {
    if (!params.address) {
      throw new Error('La dirección es requerida');
    }

    if (params.quote && typeof params.quote !== 'string') {
      throw new Error('La divisa quote debe ser una cadena válida');
    }

    if (params.tokens && !Array.isArray(params.tokens)) {
      throw new Error('Los tokens deben ser un array válido');
    }
  }

  /**
   * Construye las posiciones a partir de los snapshots.
   * 
   * @private
   * @param snapshots - Snapshots de balance
   * @param targetQuote - Divisa objetivo
   * @returns Promise con array de posiciones
   */
  private async buildPositions(
    snapshots: BalanceSnapshot[],
    targetQuote: string
  ): Promise<Position[]> {
    const positions: Position[] = [];

    for (const snapshot of snapshots) {
      // Convertir precio si es necesario
      let priceFiat = snapshot.priceFiat;
      
      if (targetQuote !== this.baseFiat && this.priceRepository) {
        // Intentar conversión de divisa (implementación simplificada)
        // En un caso real, se buscaría el rate de conversión
        // Por ahora, mantener el precio original si no hay conversión disponible
        priceFiat = snapshot.priceFiat;
      }

      const valueFiat = this.roundToTwoDecimals(
        parseFloat(snapshot.balanceDecimal) * priceFiat
      );

      positions.push({
        chainId: snapshot.chainId.value,
        token: snapshot.token,
        balanceDecimal: snapshot.balanceDecimal,
        priceFiat,
        valueFiat
      });
    }

    return positions;
  }

  /**
   * Redondea un valor a 2 decimales para cálculos fiat.
   * 
   * @private
   * @param value - Valor a redondear
   * @returns Valor redondeado a 2 decimales
   */
  private roundToTwoDecimals(value: number): number {
    return Math.round(value * 100) / 100;
  }
}