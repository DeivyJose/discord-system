import type {
  RolePhaseActionTimeOrchestratorResult,
  RolePhaseActionTimeTransport,
} from './rolePhaseActionTimeOrchestratorTypes.js';

import type {
  RolePhaseDurableAuthorizationClaimResult,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

export type RolePhaseDurableActionTimeBindingStatus =
  | 'blocked_before_claim'
  | 'blocked_after_claim'
  | 'transport_failed'
  | 'postcondition_failed'
  | 'completed_local';

export interface RolePhaseDurableActionTimeBindingResult {
  schemaVersion: 1;

  status:
    RolePhaseDurableActionTimeBindingStatus;

  durableClaim:
    RolePhaseDurableAuthorizationClaimResult;

  actionTimeResult:
    RolePhaseActionTimeOrchestratorResult |
    null;

  claimConsumed: boolean;

  transportAttempts: number;

  mutationCalls: number;

  requiresManualInspection: boolean;

  executionAllowed: false;

  realTransportAllowed: false;
}

export type RolePhaseDurableActionTimeTransport =
  RolePhaseActionTimeTransport;
