import { Watch, Alert } from '../entities';
import { AlertRepository } from '../repositories';

/**
 * Entrada para evaluación de alerta
 */
export interface EvaluationInput {
  /** Watch a evaluar */
  watch: Watch;
  /** Valor actual en la misma unidad que el umbral configurado */
  currentValue: number;
  /** Timestamp actual (opcional, por defecto Date.now()) */
  now?: Date;
  /** Timestamp de la última alerta enviada (opcional) */
  lastAlertAt?: Date | null;
}

/**
 * Resultado de la evaluación
 */
export interface EvaluationResult {
  /** Indica si debe enviarse una alerta */
  shouldAlert: boolean;
  /** Razón por la cual no se debe enviar alerta (opcional) */
  reason?: string;
  /** Próxima fecha disponible para enviar alerta (opcional) */
  nextAvailableAt?: Date;
}

/**
 * Entrada para construcción de alerta
 */
export interface BuildAlertInput {
  /** Watch que generó la alerta */
  watch: Watch;
  /** Valor actual que causó el breach */
  currentValue: number;
  /** Canales utilizados para envío */
  channelsUsed: {
    email?: boolean;
    telegram?: boolean;
  };
  /** Timestamp de envío (opcional, por defecto Date.now()) */
  now?: Date;
}

/**
 * Servicio de dominio para evaluación de umbrales y gestión de alertas.
 * 
 * Determina si debe dispararse una alerta para un Watch dado el valor actual
 * y construye la entidad Alert aplicando reglas de cooldown y validaciones.
 */
export class AlertService {
  private readonly alertRepository: AlertRepository;

  /**
   * Crea una nueva instancia del servicio de alertas.
   * 
   * @param alertRepository - Repositorio para acceder a alertas históricas
   */
  constructor(alertRepository: AlertRepository) {
    this.alertRepository = alertRepository;
  }

  /**
   * Evalúa si debe enviarse una alerta para un watch dado.
   * 
   * Reglas de negocio aplicadas:
   * - Verifica si hay breach usando watch.isBreach(currentValue)
   * - Aplica cooldown usando watch.canSendAlert(lastAlertAt, now)
   * - Si watch.isActive === false, no envía alerta
   * - Si lastAlertAt no se proporciona, lo consulta del repositorio
   * 
   * @param input - Datos de entrada para la evaluación
   * @returns Promise con el resultado de la evaluación
   * @throws Error si currentValue < 0 o si hay problemas de consulta
   */
  async evaluate(input: EvaluationInput): Promise<EvaluationResult> {
    this.validateEvaluationInput(input);

    const now = input.now || new Date();
    const { watch, currentValue } = input;

    // Verificar si el watch está activo
    if (!watch.isActive) {
      return {
        shouldAlert: false,
        reason: 'inactive'
      };
    }

    // Verificar si hay breach
    if (!watch.isBreach(currentValue)) {
      return {
        shouldAlert: false,
        reason: 'no_breach'
      };
    }

    // Obtener timestamp de última alerta
    let lastAlertAt = input.lastAlertAt;
    if (lastAlertAt === undefined) {
      if (!watch.id) {
        throw new Error('Watch debe tener ID para consultar última alerta del repositorio');
      }

      try {
        const lastAlert = await this.alertRepository.findLastByWatch(watch.id);
        lastAlertAt = lastAlert?.sentAt || null;
      } catch (error) {
        throw new Error(`Error al consultar última alerta: ${error instanceof Error ? error.message : 'Error desconocido'}`);
      }
    }

    // Verificar cooldown
    if (!watch.canSendAlert(lastAlertAt, now)) {
      const nextAvailableAt = watch.nextAvailableAlertAt(lastAlertAt);
      return {
        shouldAlert: false,
        reason: 'cooldown',
        nextAvailableAt
      };
    }

    return {
      shouldAlert: true
    };
  }

  /**
   * Construye una entidad Alert a partir de un breach detectado.
   * 
   * Genera un mensaje consistente y valida que al menos un canal
   * esté marcado como utilizado.
   * 
   * @param input - Datos de entrada para construcción de alerta
   * @returns Nueva instancia de Alert
   * @throws Error si no hay canales marcados o datos inválidos
   */
  buildAlert(input: BuildAlertInput): Alert {
    this.validateBuildAlertInput(input);

    const now = input.now || new Date();
    const { watch, currentValue, channelsUsed } = input;

    // Validar que al menos un canal esté marcado
    const hasChannels = Object.values(channelsUsed).some(used => used === true);
    if (!hasChannels) {
      throw new Error('Al menos un canal debe estar marcado como utilizado');
    }

    // Generar mensaje de alerta
    const message = this.generateAlertMessage(watch, currentValue);

    // Determinar tipo de breach
    const breachType = watch.threshold.type;
    const thresholdValue = watch.threshold.value;

    return Alert.create({
      watchId: watch.id!,
      breachType,
      currentValue,
      thresholdValue,
      sentChannels: {
        email: channelsUsed.email || false,
        telegram: channelsUsed.telegram || false
      },
      message,
      sentAt: now
    });
  }

  /**
   * Valida la entrada para evaluación.
   * 
   * @private
   * @param input - Entrada a validar
   * @throws Error si la entrada es inválida
   */
  private validateEvaluationInput(input: EvaluationInput): void {
    if (!input.watch) {
      throw new Error('Watch es requerido');
    }

    if (typeof input.currentValue !== 'number' || input.currentValue < 0) {
      throw new Error('currentValue debe ser un número no negativo');
    }

    if (input.now && input.now > new Date()) {
      throw new Error('now no puede estar en el futuro');
    }
  }

  /**
   * Valida la entrada para construcción de alerta.
   * 
   * @private
   * @param input - Entrada a validar
   * @throws Error si la entrada es inválida
   */
  private validateBuildAlertInput(input: BuildAlertInput): void {
    if (!input.watch) {
      throw new Error('Watch es requerido');
    }

    if (!input.watch.id) {
      throw new Error('Watch debe tener ID para crear alerta');
    }

    if (typeof input.currentValue !== 'number' || input.currentValue < 0) {
      throw new Error('currentValue debe ser un número no negativo');
    }

    if (!input.channelsUsed || typeof input.channelsUsed !== 'object') {
      throw new Error('channelsUsed es requerido');
    }

    if (input.now && input.now > new Date()) {
      throw new Error('now no puede estar en el futuro');
    }
  }

  /**
   * Genera un mensaje de alerta consistente.
   * 
   * @private
   * @param watch - Watch que generó la alerta
   * @param currentValue - Valor actual
   * @returns Mensaje de alerta
   */
  private generateAlertMessage(watch: Watch, currentValue: number): string {
    const { type, value: thresholdValue } = watch.threshold;
    const direction = type === 'above' ? 'por encima' : 'por debajo';
    const symbol = watch.token.symbol;
    const address = watch.address.value.slice(0, 8) + '...';

    return `Alerta: ${symbol} en ${address} está ${direction} del umbral. ` +
           `Valor actual: ${currentValue}, Umbral: ${thresholdValue}`;
  }
}