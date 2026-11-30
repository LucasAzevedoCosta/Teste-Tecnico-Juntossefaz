// Lê e valida as variáveis de ambiente uma única vez, na inicialização.
// Se faltar algo obrigatório, o app nem sobe e diz exatamente o que falta (ARQ-08).
const { z } = require('zod');

class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

// No .env, "JSF_API_TOKEN=" chega como texto vazio; tratamos como "não informado".
const emptyToUndefined = (value) => (value === '' ? undefined : value);
const optionalText = z.preprocess(emptyToUndefined, z.string().optional());
const textWithDefault = (fallback) => z.preprocess(emptyToUndefined, z.string().default(fallback));
const urlWithDefault = (fallback) =>
  z.preprocess(emptyToUndefined, z.url({ error: 'precisa ser uma URL válida' }).default(fallback));

const schema = z.object({
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z
      .enum(['development', 'test', 'production'], {
        error: "use 'development', 'test' ou 'production'",
      })
      .default('development'),
  ),
  PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(3000)),
  DATABASE_URL: z
    .string({ error: 'obrigatória' })
    .regex(/^postgres(ql)?:\/\//, { error: 'precisa começar com postgres://' }),
  SESSION_SECRET: z
    .string({ error: 'obrigatória' })
    .min(32, { error: 'precisa ter pelo menos 32 caracteres' }),
  APP_BASE_URL: urlWithDefault('http://localhost:3000'),
  STORAGE_DIR: textWithDefault('storage/private'),
  AFFILIATE_COOKIE_DAYS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(30),
  ),
  // z.coerce.boolean() transformaria o texto 'false' em true; por isso enum + transform (ADR-021).
  PAYMENT_SIMULATION_ENABLED: z.preprocess(
    emptyToUndefined,
    z
      .enum(['true', 'false'], { error: "use 'true' ou 'false'" })
      .default('false')
      .transform((value) => value === 'true'),
  ),
  JSF_API_URL: urlWithDefault('https://www.juntosefaz.com.br/gateway/api/v1'),
  JSF_API_TOKEN: optionalText,
  PAGSMILE_API_URL: urlWithDefault('https://gateway-test.pagsmile.com'),
  PAGSMILE_APP_ID: optionalText,
  PAGSMILE_SECURITY_KEY: optionalText,
  PAGSMILE_WEBHOOK_SECRET: optionalText,
  LOG_LEVEL: z.preprocess(
    emptyToUndefined,
    z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
  ),
});

/**
 * Valida as variáveis e devolve a configuração já organizada por assunto.
 * @param {Record<string, string|undefined>} source normalmente process.env
 */
function loadEnv(source = process.env) {
  const result = schema.safeParse(source);
  if (!result.success) {
    // Só o nome da variável e o motivo; nunca o valor recebido (pode ser um segredo).
    const problems = result.error.issues.map(
      (issue) => `- ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new ConfigError(`Configuração inválida no .env:\n${problems.join('\n')}`);
  }

  const env = result.data;
  const appBaseUrl = env.APP_BASE_URL.replace(/\/+$/, '');
  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    isTest: env.NODE_ENV === 'test',
    port: env.PORT,
    databaseUrl: env.DATABASE_URL,
    sessionSecret: env.SESSION_SECRET,
    appBaseUrl,
    storageDir: env.STORAGE_DIR,
    affiliateCookieDays: env.AFFILIATE_COOKIE_DAYS,
    paymentSimulationEnabled: env.PAYMENT_SIMULATION_ENABLED,
    logLevel: env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info'),
    jsf: { baseUrl: env.JSF_API_URL, token: env.JSF_API_TOKEN },
    pagsmile: {
      baseUrl: env.PAGSMILE_API_URL,
      appId: env.PAGSMILE_APP_ID,
      securityKey: env.PAGSMILE_SECURITY_KEY,
      webhookSecret: env.PAGSMILE_WEBHOOK_SECRET,
      notifyUrl: `${appBaseUrl}/api/webhooks/pagsmile`,
    },
  };
}

module.exports = { loadEnv, ConfigError };
