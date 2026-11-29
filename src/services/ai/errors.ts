import type { RouteDecision } from './types';

/** Thrown when the job needs a cloud send and the user has not agreed yet. */
export class CloudConsentError extends Error {
  readonly decision: RouteDecision;
  constructor(decision: RouteDecision) {
    super('This job needs your OK before it goes to the cloud.');
    this.name = 'CloudConsentError';
    this.decision = decision;
  }
}

/** Thrown when policy blocks the job (e.g. Confidential would need the cloud). */
export class JobBlockedError extends Error {
  readonly decision: RouteDecision;
  constructor(decision: RouteDecision) {
    super(decision.reason);
    this.name = 'JobBlockedError';
    this.decision = decision;
  }
}
