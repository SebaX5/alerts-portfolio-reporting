import pino, { Logger, LoggerOptions } from 'pino';
import { getConfig } from './env.js';

/**
 * Configuración del logger basada en el entorno
 */
function getLoggerConfig(): LoggerOptions {
  const config = getConfig();
  const isDevelopment = config.NODE_ENV === 'development';
  const isTest = config.NODE_ENV === 'test';

  const baseConfig: LoggerOptions = {
    level: isTest ? 'silent' : config.LOG_LEVEL,
    
    // Serializers para objetos comunes
    serializers: {
      err: pino.stdSerializers.err,
      error: pino.stdSerializers.err,
      req: pino.stdSerializers.req,
      res: pino.stdSerializers.res,
    },

    // Redactar campos sensibles
    redact: {
      paths: [
        'password',
        'pass',
        'token',
        'secret',
        'key',
        'authorization',
        'cookie',
        'DATABASE_URL',
        'REDIS_URL',
        'EMAIL_PASS',
        'TELEGRAM_BOT_TOKEN',
        'JWT_SECRET',
        '*.password',
        '*.pass',
        '*.token',
        '*.secret',
        '*.key',
        'req.headers.authorization',
        'req.headers.cookie',
      ],
      censor: '[REDACTED]',
    },

    // Formatters personalizados
    formatters: {
      level: (label) => ({ level: label }),
      bindings: (bindings) => ({
        pid: bindings.pid,
        hostname: bindings.hostname,
        service: 'alerts-portfolio-reporting',
      }),
    },

    // Timestamp en formato ISO
    timestamp: pino.stdTimeFunctions.isoTime,
  };

  // Configuración específica por entorno
  if (isDevelopment) {
    return {
      ...baseConfig,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'HH:MM:ss Z',
          ignore: 'pid,hostname',
          messageFormat: '{service} [{level}]: {msg}',
        },
      },
    };
  }

  // Producción: JSON estructurado
  return baseConfig;
}

/**
 * Logger principal de la aplicación
 */
export const logger: Logger = pino(getLoggerConfig());

/**
 * Crea un logger con configuración personalizada
 * @param overrides Configuración adicional o sobrescribir
 * @returns Nueva instancia de logger
 */
export function createLogger(overrides?: Partial<LoggerOptions>): Logger {
  const config = getLoggerConfig();
  return pino({ ...config, ...overrides });
}

/**
 * Crea un child logger con contexto adicional
 * @param bindings Campos de contexto a incluir en todos los logs
 * @returns Child logger con contexto
 */
export function getChildLogger(bindings: Record<string, unknown>): Logger {
  return logger.child(bindings);
}

/**
 * Crea loggers especializados para diferentes módulos
 */
export const loggers = {
  /**
   * Logger para el servidor HTTP
   */
  http: getChildLogger({ module: 'http' }),

  /**
   * Logger para workers y colas
   */
  worker: getChildLogger({ module: 'worker' }),

  /**
   * Logger para base de datos
   */
  database: getChildLogger({ module: 'database' }),

  /**
   * Logger para servicios externos (APIs, blockchain)
   */
  external: getChildLogger({ module: 'external' }),

  /**
   * Logger para el dominio de negocio
   */
  domain: getChildLogger({ module: 'domain' }),

  /**
   * Logger para casos de uso
   */
  usecase: getChildLogger({ module: 'usecase' }),

  /**
   * Logger para alertas y notificaciones
   */
  alert: getChildLogger({ module: 'alert' }),

  /**
   * Logger para portfolio y reportes
   */
  portfolio: getChildLogger({ module: 'portfolio' }),
};

/**
 * Utilidades para integración con Fastify
 * 
 * Ejemplo de uso en el servidor:
 * ```typescript
 * import { getFastifyLoggerConfig } from '@config/logger.js';
 * 
 * const server = fastify({
 *   logger: getFastifyLoggerConfig(),
 * });
 * ```
 */
export function getFastifyLoggerConfig(): LoggerOptions | boolean {
  const config = getConfig();
  
  // En tests, deshabilitar logging de Fastify
  if (config.NODE_ENV === 'test') {
    return false;
  }

  return getLoggerConfig();
}

/**
 * Utilidades para cierre limpio del logger
 */
export const loggerUtils = {
  /**
   * Fuerza el flush de todos los logs pendientes
   * Útil antes del shutdown de la aplicación
   */
  async flush(): Promise<void> {
    return new Promise((resolve) => {
      logger.flush();
      // Dar tiempo para que se escriban los logs
      setTimeout(resolve, 100);
    });
  },

  /**
   * Configura handlers para cierre limpio
   * Debe llamarse al inicio de la aplicación
   */
  setupGracefulShutdown(): void {
    const signals = ['SIGINT', 'SIGTERM', 'SIGUSR2'] as const;
    
    signals.forEach((signal) => {
      process.on(signal, async () => {
        logger.info(`Recibida señal ${signal}, cerrando aplicación...`);
        await loggerUtils.flush();
        process.exit(0);
      });
    });

    // Manejar errores no capturados
    process.on('uncaughtException', (error) => {
      logger.fatal({ err: error }, 'Excepción no capturada');
      loggerUtils.flush().finally(() => process.exit(1));
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.fatal(
        { reason, promise },
        'Promise rechazada no manejada'
      );
      loggerUtils.flush().finally(() => process.exit(1));
    });
  },
};

/**
 * Middleware para agregar requestId a los logs
 * @param requestId ID único de la petición
 * @returns Child logger con requestId
 */
export function getRequestLogger(requestId: string): Logger {
  return getChildLogger({ requestId });
}

/**
 * Helper para loggear métricas de rendimiento
 * @param operation Nombre de la operación
 * @param startTime Tiempo de inicio (Date.now())
 * @param metadata Metadatos adicionales
 */
export function logPerformance(
  operation: string,
  startTime: number,
  metadata?: Record<string, unknown>
): void {
  const duration = Date.now() - startTime;
  logger.info(
    {
      operation,
      duration,
      ...metadata,
    },
    `Operación completada: ${operation} (${duration}ms)`
  );
}

/**
 * Helper para loggear errores de manera consistente
 * @param error Error a loggear
 * @param context Contexto adicional
 * @param level Nivel de log (default: error)
 */
export function logError(
  error: Error | unknown,
  context?: Record<string, unknown>,
  level: 'warn' | 'error' | 'fatal' = 'error'
): void {
  const errorObj = error instanceof Error ? error : new Error(String(error));
  
  logger[level](
    {
      err: errorObj,
      ...context,
    },
    `Error: ${errorObj.message}`
  );
}

// Configurar cierre limpio al importar el módulo
loggerUtils.setupGracefulShutdown();

// Log inicial
logger.info('🚀 Logger inicializado correctamente');