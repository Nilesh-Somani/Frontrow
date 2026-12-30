/**
 * Lightweight per-provider circuit breaker with failure thresholds and HTTP 403/429 cooldowns.
 */

export class ProviderCircuitBreaker {
    constructor({ failureThreshold = 2, cooldownMs = 5 * 60 * 1000, rateLimitCooldownMs = 10 * 60 * 1000 } = {}) {
        this.failureThreshold = failureThreshold;
        this.cooldownMs = cooldownMs;
        this.rateLimitCooldownMs = rateLimitCooldownMs;
        this.states = new Map();
    }

    _getState(provider) {
        if (!this.states.has(provider)) {
            this.states.set(provider, { failures: 0, cooldownUntil: 0 });
        }
        return this.states.get(provider);
    }

    isOpen(provider) {
        const state = this.states.get(provider);
        if (!state) return false;
        if (state.cooldownUntil > Date.now()) {
            return true;
        }
        if (state.cooldownUntil > 0 && state.cooldownUntil <= Date.now()) {
            state.cooldownUntil = 0;
            state.failures = 0;
        }
        return false;
    }

    recordSuccess(provider) {
        this.states.set(provider, { failures: 0, cooldownUntil: 0 });
    }

    recordFailure(provider, statusCode = null) {
        const state = this._getState(provider);
        if (statusCode === 403 || statusCode === 429) {
            state.failures = this.failureThreshold;
            state.cooldownUntil = Date.now() + this.rateLimitCooldownMs;
            return;
        }
        state.failures += 1;
        if (state.failures >= this.failureThreshold) {
            state.cooldownUntil = Date.now() + this.cooldownMs;
        }
    }

    reset(provider) {
        if (provider) {
            this.states.delete(provider);
        } else {
            this.states.clear();
        }
    }
}
