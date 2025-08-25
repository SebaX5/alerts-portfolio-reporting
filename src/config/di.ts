import { Logger } from 'pino';
import { AppConfig } from './env.js';
import { logger } from './logger.js';

/**
 * Tokens para identificar dependencias en el contenedor
 * Organizados por capas de la arquitectura hexagonal
 */
export const DI_TOKENS = {
  // Configuración y logging
  APP_CONFIG: 'APP_CONFIG',
  APP_LOGGER: 'APP_LOGGER',

  // Infraestructura - Base de datos
  DATA_SOURCE: 'DATA_SOURCE',

  // Repositorios (Ports)
  WATCH_REPOSITORY: 'WATCH_REPOSITORY',
  SNAPSHOT_REPOSITORY: 'SNAPSHOT_REPOSITORY',
  ALERT_REPOSITORY: 'ALERT_REPOSITORY',
  PRICE_REPOSITORY: 'PRICE_REPOSITORY',
  USER_REPOSITORY: 'USER_REPOSITORY',
  TRANSACTION_REPOSITORY: 'TRANSACTION_REPOSITORY',

  // Servicios de dominio
  PORTFOLIO_SERVICE: 'PORTFOLIO_SERVICE',
  REPORT_SERVICE: 'REPORT_SERVICE',
  ALERT_SERVICE: 'ALERT_SERVICE',
  PRICE_SERVICE: 'PRICE_SERVICE',

  // Casos de uso (Application Layer)
  CREATE_WATCH_UC: 'CREATE_WATCH_UC',
  LIST_WATCH_UC: 'LIST_WATCH_UC',
  REMOVE_WATCH_UC: 'REMOVE_WATCH_UC',
  UPDATE_WATCH_UC: 'UPDATE_WATCH_UC',
  GET_PORTFOLIO_UC: 'GET_PORTFOLIO_UC',
  GET_PORTFOLIO_HISTORY_UC: 'GET_PORTFOLIO_HISTORY_UC',
  GENERATE_CSV_UC: 'GENERATE_CSV_UC',
  CHECK_THRESHOLDS_UC: 'CHECK_THRESHOLDS_UC',
  POLL_BALANCES_UC: 'POLL_BALANCES_UC',
  SEND_ALERT_UC: 'SEND_ALERT_UC',

  // Colas y Workers
  BULL_QUEUES: 'BULL_QUEUES',
  QUEUE_BALANCE_POLL: 'QUEUE_BALANCE_POLL',
  QUEUE_ALERT_THRESHOLD: 'QUEUE_ALERT_THRESHOLD',
  QUEUE_REPORT_CSV: 'QUEUE_REPORT_CSV',
  QUEUE_NOTIFICATION: 'QUEUE_NOTIFICATION',

  // Adaptadores externos (Driven Ports)
  PRICE_ORACLE: 'PRICE_ORACLE',
  MAILER: 'MAILER',
  TELEGRAM_BOT: 'TELEGRAM_BOT',
  EVM_PROVIDER_REGISTRY: 'EVM_PROVIDER_REGISTRY',
  BLOCKCHAIN_SERVICE: 'BLOCKCHAIN_SERVICE',
} as const;

export type DIToken = typeof DI_TOKENS[keyof typeof DI_TOKENS];

/**
 * Tipo para las fábricas de dependencias
 */
type DependencyFactory<T = unknown> = () => T | Promise<T>;

/**
 * Interfaz del contenedor de dependencias
 */
export interface DIContainer {
  register<T>(token: string, factory: DependencyFactory<T> | T): void;
  resolve<T>(token: string): T;
  reset(): void;
  override<T>(token: string, instance: T): void;
  isRegistered(token: string): boolean;
  snapshot(): Map<string, unknown>;
  restore(snapshot: Map<string, unknown>): void;
}

/**
 * Implementación del contenedor de dependencias
 * Utiliza patrón Singleton con resolución lazy
 */
class DIContainerImpl implements DIContainer {
  private factories = new Map<string, DependencyFactory>();
  private instances = new Map<string, unknown>();
  private snapshots: Map<string, unknown>[] = [];

  /**
   * Registra una dependencia en el contenedor
   * @param token Identificador único de la dependencia
   * @param factoryOrInstance Fábrica o instancia directa
   */
  register<T>(token: string, factoryOrInstance: DependencyFactory<T> | T): void {
    if (this.factories.has(token)) {
      logger.warn(`Dependencia '${token}' ya está registrada, sobrescribiendo...`);
    }

    if (typeof factoryOrInstance === 'function') {
      this.factories.set(token, factoryOrInstance as DependencyFactory);
    } else {
      // Si es una instancia directa, crear una factory que la retorne
      this.factories.set(token, () => factoryOrInstance);
    }

    // Limpiar instancia cacheada si existe
    this.instances.delete(token);

    logger.debug(`Dependencia registrada: ${token}`);
  }

  /**
   * Resuelve una dependencia del contenedor
   * @param token Identificador de la dependencia
   * @returns Instancia de la dependencia
   * @throws Error si la dependencia no está registrada
   */
  resolve<T>(token: string): T {
    // Verificar si ya tenemos la instancia cacheada
    if (this.instances.has(token)) {
      return this.instances.get(token) as T;
    }

    // Verificar si tenemos la factory
    const factory = this.factories.get(token);
    if (!factory) {
      const availableTokens = Array.from(this.factories.keys()).join(', ');
      throw new Error(
        `❌ Dependencia '${token}' no está registrada.\n\n` +
        `💡 Asegúrate de llamar buildContainer() antes de resolver dependencias.\n` +
        `📋 Dependencias disponibles: ${availableTokens || 'ninguna'}`
      );
    }

    try {
      // Ejecutar la factory y cachear el resultado
      const instance = factory();
      this.instances.set(token, instance);
      
      logger.debug(`Dependencia resuelta: ${token}`);
      return instance as T;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      throw new Error(
        `💥 Error al resolver dependencia '${token}': ${errorMsg}\n\n` +
        `🔍 Verifica que todas las dependencias requeridas estén disponibles.`
      );
    }
  }

  /**
   * Resetea el contenedor (útil para tests)
   */
  reset(): void {
    this.factories.clear();
    this.instances.clear();
    this.snapshots = [];
    logger.debug('Contenedor DI reseteado');
  }

  /**
   * Sobrescribe una dependencia (útil para tests)
   * @param token Identificador de la dependencia
   * @param instance Nueva instancia
   */
  override<T>(token: string, instance: T): void {
    this.instances.set(token, instance);
    logger.debug(`Dependencia sobrescrita: ${token}`);
  }

  /**
   * Verifica si una dependencia está registrada
   * @param token Identificador de la dependencia
   * @returns true si está registrada
   */
  isRegistered(token: string): boolean {
    return this.factories.has(token);
  }

  /**
   * Crea un snapshot del estado actual (para tests)
   * @returns Snapshot del estado
   */
  snapshot(): Map<string, unknown> {
    const snapshot = new Map(this.instances);
    this.snapshots.push(snapshot);
    return snapshot;
  }

  /**
   * Restaura un snapshot previo (para tests)
   * @param snapshot Snapshot a restaurar
   */
  restore(snapshot: Map<string, unknown>): void {
    this.instances = new Map(snapshot);
    logger.debug('Snapshot restaurado');
  }
}

/**
 * Instancia singleton del contenedor
 */
const container = new DIContainerImpl();

/**
 * Funciones públicas del contenedor
 */
export const register = container.register.bind(container);
export const resolve = container.resolve.bind(container);
export const reset = container.reset.bind(container);
export const override = container.override.bind(container);
export const isRegistered = container.isRegistered.bind(container);
export const snapshot = container.snapshot.bind(container);
export const restore = container.restore.bind(container);

/**
 * Construye y configura el contenedor con todas las dependencias
 * @param config Configuración de la aplicación
 * @param appLogger Logger de la aplicación
 */
export function buildContainer(config: AppConfig, appLogger: Logger): void {
  logger.info('🔧 Construyendo contenedor de dependencias...');

  try {
    // Registrar configuración y logger
    register(DI_TOKENS.APP_CONFIG, config);
    register(DI_TOKENS.APP_LOGGER, appLogger);

    // Registrar dependencias según el entorno
    if (config.NODE_ENV === 'test') {
      registerTestDependencies(config);
    } else {
      registerProductionDependencies(config);
    }

    logger.info('✅ Contenedor de dependencias construido exitosamente');
  } catch (error) {
    logger.error({ err: error }, '💥 Error construyendo contenedor de dependencias');
    throw error;
  }
}

/**
 * Registra dependencias para entorno de producción/desarrollo
 */
function registerProductionDependencies(config: AppConfig): void {
  // Infraestructura - Base de datos
  register(DI_TOKENS.DATA_SOURCE, () => {
    // Lazy import para evitar ciclos de dependencia
    return import('@infra/database/data-source.js').then(m => m.getDataSource());
  });

  // Repositorios
  register(DI_TOKENS.WATCH_REPOSITORY, () => {
    return import('@infra/repositories/watch.repository.js').then(m => 
      new m.WatchRepository(resolve(DI_TOKENS.DATA_SOURCE))
    );
  });

  register(DI_TOKENS.SNAPSHOT_REPOSITORY, () => {
    return import('@infra/repositories/snapshot.repository.js').then(m => 
      new m.SnapshotRepository(resolve(DI_TOKENS.DATA_SOURCE))
    );
  });

  register(DI_TOKENS.ALERT_REPOSITORY, () => {
    return import('@infra/repositories/alert.repository.js').then(m => 
      new m.AlertRepository(resolve(DI_TOKENS.DATA_SOURCE))
    );
  });

  register(DI_TOKENS.PRICE_REPOSITORY, () => {
    return import('@infra/repositories/price.repository.js').then(m => 
      new m.PriceRepository(resolve(DI_TOKENS.DATA_SOURCE))
    );
  });

  // Adaptadores externos
  register(DI_TOKENS.PRICE_ORACLE, () => {
    return import('@infra/adapters/price-oracle.adapter.js').then(m => 
      new m.PriceOracleAdapter(config, resolve(DI_TOKENS.APP_LOGGER))
    );
  });

  register(DI_TOKENS.MAILER, () => {
    return import('@infra/adapters/mailer.adapter.js').then(m => 
      new m.MailerAdapter(config, resolve(DI_TOKENS.APP_LOGGER))
    );
  });

  register(DI_TOKENS.TELEGRAM_BOT, () => {
    return import('@infra/adapters/telegram.adapter.js').then(m => 
      new m.TelegramAdapter(config, resolve(DI_TOKENS.APP_LOGGER))
    );
  });

  register(DI_TOKENS.EVM_PROVIDER_REGISTRY, () => {
    return import('@infra/adapters/evm-provider.adapter.js').then(m => 
      new m.EvmProviderRegistry(config, resolve(DI_TOKENS.APP_LOGGER))
    );
  });

  // Servicios de dominio
  register(DI_TOKENS.PORTFOLIO_SERVICE, () => {
    return import('@domain/services/portfolio.service.js').then(m => 
      new m.PortfolioService(
        resolve(DI_TOKENS.WATCH_REPOSITORY),
        resolve(DI_TOKENS.SNAPSHOT_REPOSITORY),
        resolve(DI_TOKENS.PRICE_SERVICE)
      )
    );
  });

  register(DI_TOKENS.ALERT_SERVICE, () => {
    return import('@domain/services/alert.service.js').then(m => 
      new m.AlertService(
        resolve(DI_TOKENS.ALERT_REPOSITORY),
        resolve(DI_TOKENS.PRICE_SERVICE)
      )
    );
  });

  // Casos de uso
  register(DI_TOKENS.CREATE_WATCH_UC, () => {
    return import('@app/use-cases/create-watch.use-case.js').then(m => 
      new m.CreateWatchUseCase(
        resolve(DI_TOKENS.WATCH_REPOSITORY),
        resolve(DI_TOKENS.EVM_PROVIDER_REGISTRY)
      )
    );
  });

  register(DI_TOKENS.GET_PORTFOLIO_UC, () => {
    return import('@app/use-cases/get-portfolio.use-case.js').then(m => 
      new m.GetPortfolioUseCase(
        resolve(DI_TOKENS.PORTFOLIO_SERVICE)
      )
    );
  });

  // Colas y Workers
  register(DI_TOKENS.BULL_QUEUES, () => {
    return import('@infra/queues/queue-manager.js').then(m => 
      new m.QueueManager(config, resolve(DI_TOKENS.APP_LOGGER))
    );
  });
}

/**
 * Registra mocks para entorno de test
 */
function registerTestDependencies(config: AppConfig): void {
  // Configuración y logger
  register(DI_TOKENS.APP_CONFIG, config);
  register(DI_TOKENS.APP_LOGGER, logger);

  // Mocks para repositorios
  register(DI_TOKENS.WATCH_REPOSITORY, () => ({
    create: jest.fn(),
    findById: jest.fn(),
    findByUserId: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  }));

  register(DI_TOKENS.SNAPSHOT_REPOSITORY, () => ({
    create: jest.fn(),
    findLatest: jest.fn(),
    findByDateRange: jest.fn(),
  }));

  register(DI_TOKENS.ALERT_REPOSITORY, () => ({
    create: jest.fn(),
    findActive: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  }));

  // Mocks para adaptadores externos
  register(DI_TOKENS.MAILER, () => ({
    sendEmail: jest.fn().mockResolvedValue(true),
  }));

  register(DI_TOKENS.TELEGRAM_BOT, () => ({
    sendMessage: jest.fn().mockResolvedValue(true),
  }));

  register(DI_TOKENS.PRICE_ORACLE, () => ({
    getPrice: jest.fn().mockResolvedValue({ price: 50000, timestamp: Date.now() }),
    getPrices: jest.fn().mockResolvedValue({}),
  }));

  register(DI_TOKENS.EVM_PROVIDER_REGISTRY, () => ({
    getProvider: jest.fn(),
    getBalance: jest.fn().mockResolvedValue('1000000000000000000'),
  }));

  logger.info('🧪 Dependencias de test registradas');
}

/**
 * Utilidades para testing
 */
export const testUtils = {
  /**
   * Crea un contenedor limpio para tests
   */
  createTestContainer(config: AppConfig): void {
    reset();
    registerTestDependencies(config);
  },

  /**
   * Sobrescribe una dependencia para un test específico
   */
  mockDependency<T>(token: string, mock: T): void {
    override(token, mock);
  },

  /**
   * Verifica que todas las dependencias críticas estén registradas
   */
  validateContainer(): void {
    const criticalTokens = [
      DI_TOKENS.APP_CONFIG,
      DI_TOKENS.APP_LOGGER,
      DI_TOKENS.WATCH_REPOSITORY,
      DI_TOKENS.ALERT_REPOSITORY,
    ];

    const missing = criticalTokens.filter(token => !isRegistered(token));
    
    if (missing.length > 0) {
      throw new Error(
        `❌ Dependencias críticas faltantes: ${missing.join(', ')}\n` +
        `💡 Asegúrate de llamar buildContainer() antes de usar el contenedor.`
      );
    }
  },
};

/**
 * Helper para resolver múltiples dependencias de una vez
 */
export function resolveMany<T extends Record<string, string>>(
  tokens: T
): { [K in keyof T]: unknown } {
  const resolved = {} as { [K in keyof T]: unknown };
  
  for (const [key, token] of Object.entries(tokens)) {
    resolved[key as keyof T] = resolve(token);
  }
  
  return resolved;
}

/**
 * Información de diagnóstico del contenedor
 */
export function getDiagnostics(): {
  registeredCount: number;
  instantiatedCount: number;
  tokens: string[];
} {
  return {
    registeredCount: container['factories'].size,
    instantiatedCount: container['instances'].size,
    tokens: Array.from(container['factories'].keys()),
  };
}

// Log inicial
logger.info('🏗️ Contenedor DI inicializado');