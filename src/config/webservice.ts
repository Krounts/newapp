const ENV_WS_KEY = String(import.meta.env.VITE_PS_WS_KEY ?? '').trim()

// Keep a fallback to avoid breaking existing local setups without .env.
export const DEFAULT_WS_KEY = ENV_WS_KEY || 'Y3ZSSUBB9YJZ4D2CJ5AQTYVZ1NHN9Q1S'
