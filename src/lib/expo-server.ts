import 'server-only'

/**
 * Whether the exhibition exists for anyone but the operator. Until it does,
 * /app/expo is not found for carpenters and suppliers and nothing links to it,
 * so the build can ship to main week by week without touching the live site.
 * Set EXPO_ENABLED=true on Vercel on the morning the first edition opens;
 * staging may set it earlier.
 */
export function expoEnabled(): boolean {
  return process.env.EXPO_ENABLED === 'true'
}
