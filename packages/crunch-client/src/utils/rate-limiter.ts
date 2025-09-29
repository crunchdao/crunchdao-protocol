/**
 * Rate limiting utility for throttling function calls
 */

export interface RateLimiterConfig {
  /**
   * Maximum requests per time window
   */
  maxRequests: number;
  /**
   * Time window in milliseconds
   */
  windowMs: number;
  /**
   * Delay between requests in milliseconds (for simple throttling)
   */
  delayMs?: number;
}

export class RateLimiter {
  private requests: number[] = [];
  private lastRequestTime = 0;

  constructor(private config: RateLimiterConfig) {}

  /**
   * Execute a function with rate limiting
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    await this.waitForSlot();
    this.recordRequest();
    return fn();
  }

  private async waitForSlot(): Promise<void> {
    const now = Date.now();

    // Simple delay-based throttling
    if (this.config.delayMs) {
      const timeSinceLastRequest = now - this.lastRequestTime;
      if (timeSinceLastRequest < this.config.delayMs) {
        await this.sleep(this.config.delayMs - timeSinceLastRequest);
      }
    }

    // Window-based rate limiting
    this.cleanupOldRequests();
    
    while (this.requests.length >= this.config.maxRequests) {
      // Wait for the oldest request to expire
      const oldestRequest = this.requests[0];
      const waitTime = oldestRequest + this.config.windowMs - Date.now();
      if (waitTime > 0) {
        await this.sleep(waitTime);
        this.cleanupOldRequests();
      } else {
        break;
      }
    }
  }

  private recordRequest(): void {
    this.requests.push(Date.now());
    this.lastRequestTime = Date.now();
  }

  private cleanupOldRequests(): void {
    const now = Date.now();
    const cutoff = now - this.config.windowMs;
    this.requests = this.requests.filter(time => time > cutoff);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Create a throttled version of any async function
 */
export function createThrottledFunction<TArgs extends any[], TReturn>(
  originalFn: (...args: TArgs) => Promise<TReturn>,
  rateLimiter: RateLimiter
): (...args: TArgs) => Promise<TReturn> {
  return async (...args: TArgs): Promise<TReturn> => {
    return rateLimiter.execute(() => originalFn(...args));
  };
}

/**
 * Default rate limiter configurations
 */
export const DEFAULT_RATE_LIMITER_CONFIGS = {
  // Conservative: 10 requests per 5 seconds
  conservative: {
    maxRequests: 10,
    windowMs: 5000,
    delayMs: 100,
  } as RateLimiterConfig,
  
  // Moderate: 20 requests per 5 seconds  
  moderate: {
    maxRequests: 20,
    windowMs: 5000,
    delayMs: 50,
  } as RateLimiterConfig,
  
  // Aggressive: 50 requests per 5 seconds
  aggressive: {
    maxRequests: 50,
    windowMs: 5000,
    delayMs: 20,
  } as RateLimiterConfig,
} as const;