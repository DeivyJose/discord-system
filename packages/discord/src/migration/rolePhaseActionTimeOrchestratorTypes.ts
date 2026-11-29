import type {
  SingleUseRolePhaseTransportResult,
} from './rolePhaseSingleOperationTransportTypes.js';

import type {
  RolePhaseActionTimeAuthorizationResult,
} from './rolePhaseActionTimeAuthorizationTypes.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

export type RolePhaseActionTimeOrchestratorStatus =
  | 'blocked_before_transport'
  | 'transport_failed'
  | 'postcondition_failed'
  | 'completed_local';

export type RolePhaseActionTimeOrchestratorFailureStage =
  | 'transport_precondition'
  | 'authorization'
  | 'authorization_binding'
  | 'transport'
  | 'post_inspection'
  | 'postcondition';

export interface RolePhaseActionTimeOrchestratorCheck {
  id: string;

  status:
    | 'pass'
    | 'block';

  details: string;
}

export interface RolePhaseActionTimeTransport {
  execute(
    request:
      RolePhaseRealTransportRequest,
  ): Promise<
    SingleUseRolePhaseTransportResult
  >;

  isConsumed():
    boolean;

  getAttempts():
    number;

  getMutationCalls():
    number;
}

export interface RolePhaseActionTimeOrchestratorFailure {
  stage:
    RolePhaseActionTimeOrchestratorFailureStage;

  message: string;
}

export interface RolePhaseActionTimeOrchestratorResult {
  schemaVersion: 1;

  status:
    RolePhaseActionTimeOrchestratorStatus;

  checks:
    RolePhaseActionTimeOrchestratorCheck[];

  authorizationResult:
    RolePhaseActionTimeAuthorizationResult |
    null;

  transportResult:
    SingleUseRolePhaseTransportResult |
    null;

  pre1CapturedAt:
    string |
    null;

  pre2CapturedAt:
    string |
    null;

  postSnapshotCapturedAt:
    string |
    null;

  transportAttempts:
    number;

  mutationCalls:
    number;

  requiresManualInspection:
    boolean;

  failure:
    RolePhaseActionTimeOrchestratorFailure |
    null;

  executionAllowed: false;

  realTransportAllowed: false;
}
