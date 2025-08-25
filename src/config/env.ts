import { z } from 'zod';

/**
 * Esquema de validación para variables de entorno
 * Incluye validación, transformación de tipos y valores por defecto
 */
const envSchema = z.object({
  // Configuración del núcleo
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  BASE_FIAT: z.enum(['USD', 'EUR', 'GBP', 'JPY']).default('USD'),

  // Base de datos y colas
  DATABASE_URL: z.string().url('DATABASE_URL debe ser una URL válida de PostgreSQL'),
  REDIS_URL: z.string().url('REDIS_URL debe ser una URL válida de Redis'),

  // Configuración de email
  EMAIL_HOST: z.string().min(1, 'EMAIL_HOST es requerido'),
  EMAIL_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  EMAIL_USER: z.string().email('EMAIL_USER debe ser un email válido'),
  EMAIL_PASS: z.string().min(1, 'EMAIL_PASS es requerido'),
  EMAIL_FROM: z.string().email('EMAIL_FROM debe ser un email válido'),

  // Configuración de Telegram
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID_DEFAULT: z.string().optional(),

  // APIs de precios (oráculos)
  PRICE_HTTP_PRIMARY: z.string().url('PRICE_HTTP_PRIMARY debe ser una URL válida'),
  PRICE_HTTP_SECONDARY: z.string().url('PRICE_HTTP_SECONDARY debe ser una URL válida'),

  // RPCs de blockchain (al menos mainnet requerido)
  RPC_EVM_MAINNET: z.string().url('RPC_EVM_MAINNET debe ser una URL válida'),
  RPC_EVM_POLYGON: z.string().url().optional(),
  RPC_EVM_BSC: z.string().url().optional(),
  RPC_EVM_ARBITRUM: z.string().url().optional(),
  RPC_EVM_OPTIMISM: z.string().url().optional(),
  RPC_EVM_AVALANCHE: z.string().url().optional(),

  // Configuración de workers y alertas
  CRON_POLL_BALANCES: z.string().regex(
    /^(\*|([0-5]?\d)) (\*|([01]?\d|2[0-3])) (\*|([0-2]?\d|3[01])) (\*|([0]?\d|1[0-2])) (\*|[0-6])$/,
    'CRON_POLL_BALANCES debe ser una expresión cron válida'
  ).default('*/5 * * * *'),
  ALERT_COOLDOWN_MINUTES: z.coerce.number().int().min(1).default(60),

  // Configuración adicional
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres').optional(),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(100),
  RATE_LIMIT_WINDOW: z.coerce.number().int().min(1000).default(900000), // 15 minutos
});

/**
 * Tipo inferido del esquema de configuración
 */
export type AppConfig = z.infer<typeof envSchema>;

/**
 * Configuración de la aplicación validada y tipada
 */
let config: AppConfig | null = null;

/**
 * Carga y valida las variables de entorno
 * @returns Configuración validada y tipada
 * @throws Error si alguna variable es inválida o falta
 */
export function loadConfig(): AppConfig {
  try {
    // Recopilar todas las variables RPC dinámicamente
    const rpcVars: Record<string, string> = {};
    Object.keys(process.env).forEach(key => {
      if (key.startsWith('RPC_') && process.env[key]) {
        rpcVars[key] = process.env[key]!;
      }
    });

    const envData = {
      ...process.env,
      ...rpcVars,
    };

    const result = envSchema.safeParse(envData);

    if (!result.success) {
      const errorMessages = result.error.errors.map(err => {
        const path = err.path.join('.');
        return `  - ${path}: ${err.message}`;
      });

      throw new Error(
        `❌ Error de configuración - Variables de entorno inválidas:\n${errorMessages.join('\n')}\n\n` +
        `💡 Revisa tu archivo .env y asegúrate de que todas las variables requeridas estén configuradas correctamente.\n` +
        `📖 Consulta .env.example para ver los valores esperados.`
      );
    }

    config = result.data;
    
    // Log de configuración cargada (sin secretos)
    const safeConfig = getSafeConfigForLogging(config);
    console.log('✅ Configuración cargada exitosamente:', JSON.stringify(safeConfig, null, 2));
    
    return config;
  } catch (error) {
    console.error('💥 Error al cargar configuración:', error);
    throw error;
  }
}

/**
 * Obtiene la configuración actual (la carga si no existe)
 * @returns Configuración validada y tipada
 */
export function getConfig(): AppConfig {
  if (!config) {
    config = loadConfig();
  }
  return config;
}

/**
 * Resetea la configuración (útil para tests)
 */
export function resetConfig(): void {
  config = null;
}

/**
 * Crea una versión segura de la configuración para logging
 * Oculta valores sensibles y muestra solo si la variable existe
 */
function getSafeConfigForLogging(config: AppConfig): Record<string, unknown> {
  const sensitiveKeys = [
    'DATABASE_URL',
    'EMAIL_PASS',
    'TELEGRAM_BOT_TOKEN',
    'JWT_SECRET',
  ];

  const safeConfig: Record<string, unknown> = {};

  Object.entries(config).forEach(([key, value]) => {
    if (sensitiveKeys.includes(key)) {
      safeConfig[key] = value ? '[REDACTED]' : '[NOT_SET]';
    } else if (key.includes('RPC_') || key.includes('PRICE_HTTP')) {
      // Para URLs de RPC y precios, mostrar solo el dominio
      try {
        const url = new URL(value as string);
        safeConfig[key] = `${url.protocol}//${url.hostname}${url.port ? ':' + url.port : ''}/***`;
      } catch {
        safeConfig[key] = '[INVALID_URL]';
      }
    } else {
      safeConfig[key] = value;
    }
  });

  return safeConfig;
}

/**
 * Valida que las variables críticas estén configuradas
 * @param config Configuración a validar
 * @throws Error si faltan variables críticas
 */
export function validateCriticalConfig(config: AppConfig): void {
  const criticalChecks = [
    {
      condition: !config.DATABASE_URL,
      message: 'DATABASE_URL es requerida para conectar a PostgreSQL'
    },
    {
      condition: !config.REDIS_URL,
      message: 'REDIS_URL es requerida para las colas de trabajo'
    },
    {
      condition: !config.EMAIL_HOST || !config.EMAIL_USER || !config.EMAIL_PASS,
      message: 'Configuración de email incompleta (EMAIL_HOST, EMAIL_USER, EMAIL_PASS)'
    },
    {
      condition: !config.PRICE_HTTP_PRIMARY,
      message: 'PRICE_HTTP_PRIMARY es requerida para obtener precios'
    },
    {
      condition: !config.RPC_EVM_MAINNET,
      message: 'RPC_EVM_MAINNET es requerida para interactuar con Ethereum'
    }
  ];

  const errors = criticalChecks
    .filter(check => check.condition)
    .map(check => check.message);

  if (errors.length > 0) {
    throw new Error(
      `❌ Configuración crítica faltante:\n${errors.map(err => `  - ${err}`).join('\n')}\n\n` +
      `💡 Asegúrate de configurar estas variables en tu archivo .env`
    );
  }
}

/**
 * Obtiene todas las URLs de RPC configuradas
 * @param config Configuración de la aplicación
 * @returns Mapa de chain -> URL de RPC
 */
export function getRpcUrls(config: AppConfig): Record<string, string> {
  const rpcUrls: Record<string, string> = {};
  
  Object.entries(config).forEach(([key, value]) => {
    if (key.startsWith('RPC_') && typeof value === 'string') {
      // Convertir RPC_EVM_MAINNET -> mainnet
      const chainName = key.replace('RPC_EVM_', '').toLowerCase();
      rpcUrls[chainName] = value;
    }
  });

  return rpcUrls;
}

/**
 * Verifica si Telegram está configurado
 * @param config Configuración de la aplicación
 * @returns true si Telegram está configurado
 */
export function isTelegramEnabled(config: AppConfig): boolean {
  return !!(config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_CHAT_ID_DEFAULT);
}

// Exportar la configuración por defecto
export const appConfig = getConfig();

// Validar configuración crítica al cargar
validateCriticalConfig(appConfig);