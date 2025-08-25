import { Address, ChainId, Token } from '../value-objects';
import { BalanceSnapshot } from '../entities';
import { SnapshotRepository } from '../repositories';

/**
 * Fila individual de la serie temporal
 */
export interface ReportRow {
  /** Timestamp UTC del punto temporal */
  ts: Date;
  /** ID de la cadena blockchain */
  chainId: number;
  /** Token de la posición */
  token: Token;
  /** Balance en formato decimal legible */
  balanceDecimal: string;
  /** Precio fiat por unidad del token */
  priceFiat: number;
  /** Valor total fiat de la posición */
  valueFiat: number;
  /** Diferencia de valor respecto al punto anterior (opcional) */
  deltaValue?: number;
  /** P/L diario agregado por token en el bucket temporal (opcional) */
  plDaily?: number;
}

/**
 * Resultado de la serie temporal
 */
export interface ReportSeriesResult {
  /** Filas de datos ordenadas por timestamp ascendente */
  rows: ReportRow[];
  /** Dirección consultada */
  address: string;
  /** Divisa de cotización utilizada */
  quote: string;
  /** Fecha de inicio del rango (opcional) */
  from?: Date;
  /** Fecha de fin del rango (opcional) */
  to?: Date;
  /** Timestamp UTC de generación del reporte */
  generatedAt: Date;
}

/**
 * Parámetros para construir serie temporal
 */
export interface BuildTimeSeriesParams {
  /** Dirección a consultar */
  address: Address;
  /** Filtrar por cadena específica (opcional) */
  chainId?: ChainId;
  /** Filtrar por token específico (opcional) */
  token?: Token;
  /** Fecha de inicio del rango (opcional) */
  from?: Date;
  /** Fecha de fin del rango (opcional) */
  to?: Date;
  /** Divisa de cotización (por defecto 'USD') */
  quote?: string;
  /** Agrupación temporal */
  groupBy?: 'day' | 'hour';
}

/**
 * Servicio de dominio para generar series temporales y métricas de P/L.
 * 
 * Produce series temporales agregadas por día/token y métricas de P/L simple
 * (mark-to-market) aptas para exportación CSV y análisis fiscal.
 */
export class ReportService {
  private readonly snapshotRepository: SnapshotRepository;
  private readonly defaultQuote: string;

  /**
   * Crea una nueva instancia del servicio de reportes.
   * 
   * @param snapshotRepository - Repositorio para acceder a snapshots históricos
   * @param defaultQuote - Divisa por defecto para reportes
   */
  constructor(
    snapshotRepository: SnapshotRepository,
    defaultQuote: string = 'USD'
  ) {
    this.snapshotRepository = snapshotRepository;
    this.defaultQuote = defaultQuote;
  }

  /**
   * Construye una serie temporal agregada con métricas de P/L.
   * 
   * Reglas de negocio aplicadas:
   * - Agrupación por día: último snapshot del día por (chainId, token)
   * - deltaValue: diferencia respecto al punto anterior mismo (chainId, token)
   * - plDaily: suma de deltaValue por token en el bucket temporal
   * - Fechas en UTC, ordenamiento por timestamp ascendente
   * - Si from/to faltan, usa rango que cubra todos los datos disponibles
   * 
   * @param params - Parámetros de la serie temporal
   * @returns Promise con el resultado de la serie
   * @throws Error si el rango es inválido o hay errores de consulta
   */
  async buildTimeSeries(params: BuildTimeSeriesParams): Promise<ReportSeriesResult> {
    this.validateTimeSeriesParams(params);

    const quote = params.quote || this.defaultQuote;
    const groupBy = params.groupBy || 'day';
    const generatedAt = new Date();

    try {
      // Determinar rango temporal efectivo
      const { from, to } = await this.determineTimeRange(params);

      // Obtener snapshots en el rango
      const snapshots = await this.snapshotRepository.findByAddressInRange(
        params.address,
        from,
        to,
        {
          chainId: params.chainId,
          token: params.token,
          orderBy: 'observedAt',
          order: 'asc'
        }
      );

      if (snapshots.length === 0) {
        return {
          rows: [],
          address: params.address.value,
          quote,
          from,
          to,
          generatedAt
        };
      }

      // Agrupar y procesar snapshots
      const groupedSnapshots = this.groupSnapshotsByTime(snapshots, groupBy);
      const rows = this.buildReportRows(groupedSnapshots, groupBy);

      return {
        rows,
        address: params.address.value,
        quote,
        from,
        to,
        generatedAt
      };
    } catch (error) {
      throw new Error(`Error al construir serie temporal: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    }
  }

  /**
   * Valida los parámetros de la serie temporal.
   * 
   * @private
   * @param params - Parámetros a validar
   * @throws Error si algún parámetro es inválido
   */
  private validateTimeSeriesParams(params: BuildTimeSeriesParams): void {
    if (!params.address) {
      throw new Error('La dirección es requerida');
    }

    if (params.from && params.to && params.from > params.to) {
      throw new Error('La fecha de inicio no puede ser posterior a la fecha de fin');
    }

    if (params.groupBy && !['day', 'hour'].includes(params.groupBy)) {
      throw new Error('groupBy debe ser "day" o "hour"');
    }
  }

  /**
   * Determina el rango temporal efectivo para la consulta.
   * 
   * @private
   * @param params - Parámetros originales
   * @returns Rango temporal con from y to definidos
   */
  private async determineTimeRange(
    params: BuildTimeSeriesParams
  ): Promise<{ from: Date; to: Date }> {
    let from = params.from;
    let to = params.to;

    // Si faltan fechas, determinar rango mínimo que cubra datos
    if (!from || !to) {
      const range = await this.snapshotRepository.findDateRangeByAddress(
        params.address,
        {
          chainId: params.chainId,
          token: params.token
        }
      );

      from = from || range.earliest;
      to = to || range.latest;
    }

    return { from, to };
  }

  /**
   * Agrupa snapshots por buckets temporales.
   * 
   * @private
   * @param snapshots - Snapshots ordenados por fecha
   * @param groupBy - Tipo de agrupación temporal
   * @returns Mapa de buckets temporales con snapshots
   */
  private groupSnapshotsByTime(
    snapshots: BalanceSnapshot[],
    groupBy: 'day' | 'hour'
  ): Map<string, Map<string, BalanceSnapshot>> {
    const groups = new Map<string, Map<string, BalanceSnapshot>>();

    for (const snapshot of snapshots) {
      const bucketKey = this.getBucketKey(snapshot.observedAt, groupBy);
      const assetKey = `${snapshot.chainId.value}-${snapshot.token.symbol}`;

      if (!groups.has(bucketKey)) {
        groups.set(bucketKey, new Map());
      }

      const bucket = groups.get(bucketKey)!;
      
      // Mantener el último snapshot del bucket para cada asset
      if (!bucket.has(assetKey) || 
          snapshot.observedAt > bucket.get(assetKey)!.observedAt) {
        bucket.set(assetKey, snapshot);
      }
    }

    return groups;
  }

  /**
   * Construye las filas del reporte con cálculos de P/L.
   * 
   * @private
   * @param groupedSnapshots - Snapshots agrupados por tiempo
   * @param groupBy - Tipo de agrupación
   * @returns Array de filas del reporte
   */
  private buildReportRows(
    groupedSnapshots: Map<string, Map<string, BalanceSnapshot>>,
    groupBy: 'day' | 'hour'
  ): ReportRow[] {
    const rows: ReportRow[] = [];
    const previousValues = new Map<string, number>(); // assetKey -> valueFiat anterior

    // Ordenar buckets por timestamp
    const sortedBuckets = Array.from(groupedSnapshots.entries())
      .sort(([a], [b]) => a.localeCompare(b));

    for (const [bucketKey, snapshots] of sortedBuckets) {
      const bucketTimestamp = this.parseBucketKey(bucketKey, groupBy);
      let bucketPL = 0;

      for (const [assetKey, snapshot] of snapshots) {
        const valueFiat = snapshot.value();
        const previousValue = previousValues.get(assetKey);
        const deltaValue = previousValue !== undefined ? valueFiat - previousValue : undefined;

        if (deltaValue !== undefined) {
          bucketPL += deltaValue;
        }

        rows.push({
          ts: bucketTimestamp,
          chainId: snapshot.chainId.value,
          token: snapshot.token,
          balanceDecimal: snapshot.balanceDecimal,
          priceFiat: snapshot.priceFiat,
          valueFiat: this.roundToTwoDecimals(valueFiat),
          deltaValue: deltaValue !== undefined ? this.roundToTwoDecimals(deltaValue) : undefined,
          plDaily: this.roundToTwoDecimals(bucketPL)
        });

        // Actualizar valor anterior
        previousValues.set(assetKey, valueFiat);
      }
    }

    return rows;
  }

  /**
   * Genera clave de bucket temporal.
   * 
   * @private
   * @param date - Fecha a procesar
   * @param groupBy - Tipo de agrupación
   * @returns Clave del bucket
   */
  private getBucketKey(date: Date, groupBy: 'day' | 'hour'): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');

    if (groupBy === 'day') {
      return `${year}-${month}-${day}`;
    } else {
      const hour = String(date.getUTCHours()).padStart(2, '0');
      return `${year}-${month}-${day}T${hour}`;
    }
  }

  /**
   * Parsea clave de bucket a timestamp.
   * 
   * @private
   * @param bucketKey - Clave del bucket
   * @param groupBy - Tipo de agrupación
   * @returns Timestamp del bucket
   */
  private parseBucketKey(bucketKey: string, groupBy: 'day' | 'hour'): Date {
    if (groupBy === 'day') {
      return new Date(`${bucketKey}T00:00:00.000Z`);
    } else {
      return new Date(`${bucketKey}:00:00.000Z`);
    }
  }

  /**
   * Redondea un valor a 2 decimales.
   * 
   * @private
   * @param value - Valor a redondear
   * @returns Valor redondeado
   */
  private roundToTwoDecimals(value: number): number {
    return Math.round(value * 100) / 100;
  }
}