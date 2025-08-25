/**
 * Servicios de dominio para lógica de negocio pura.
 * 
 * Los servicios operan sobre puertos (interfaces de repositorio) y entidades/VOs,
 * implementando reglas de negocio complejas como agregación de portfolio,
 * generación de reportes fiscales y evaluación de alertas.
 */

export { PortfolioService } from './PortfolioService';
export type { 
  Position, 
  PortfolioTotals, 
  PortfolioResult, 
  GetPortfolioParams 
} from './PortfolioService';

export { ReportService } from './ReportService';
export type { 
  ReportRow, 
  ReportSeriesResult, 
  BuildTimeSeriesParams 
} from './ReportService';

export { AlertService } from './AlertService';
export type { 
  EvaluationInput, 
  EvaluationResult, 
  BuildAlertInput 
} from './AlertService';