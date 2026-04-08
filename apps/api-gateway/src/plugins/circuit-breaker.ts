import CircuitBreaker from 'opossum';
import type { ServiceName } from '../config.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AsyncFn = (...args: any[]) => Promise<unknown>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const breakers = new Map<ServiceName, CircuitBreaker<any>>();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getBreaker(service: ServiceName, fn: AsyncFn): CircuitBreaker<any> {
  if (!breakers.has(service)) {
    const breaker = new CircuitBreaker(fn, {
      timeout: 10000,           // 10s request timeout
      errorThresholdPercentage: 50,  // open after 50% failures
      resetTimeout: 30000,       // try again after 30s
      volumeThreshold: 5,       // need 5 requests to trip
    });

    breaker.on('open', () => {
      console.warn(`[circuit-breaker] ${service} circuit OPEN`);
    });
    breaker.on('halfOpen', () => {
      console.warn(`[circuit-breaker] ${service} circuit HALF-OPEN`);
    });
    breaker.on('close', () => {
      console.info(`[circuit-breaker] ${service} circuit CLOSED`);
    });

    breakers.set(service, breaker);
  }
  return breakers.get(service)!;
}

export { getBreaker };
