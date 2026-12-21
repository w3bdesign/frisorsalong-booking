/**
 * Request limits per client IP. The global limit is generous because the TV
 * display and the payment return page poll; sign-in, registration and payment
 * start get tighter limits on their routes.
 */
const MINUTE = 60_000;

export const GLOBAL_RATE_LIMIT = { ttl: MINUTE, limit: 300 };
export const AUTH_RATE_LIMIT = { default: { ttl: MINUTE, limit: 10 } };
export const PAYMENT_START_RATE_LIMIT = { default: { ttl: MINUTE, limit: 20 } };

export const RATE_LIMIT_MESSAGE = "For mange forespørsler. Vent litt og prøv igjen.";
