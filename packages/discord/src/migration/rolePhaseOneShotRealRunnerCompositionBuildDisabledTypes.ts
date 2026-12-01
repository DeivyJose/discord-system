import type {
  BuildDisabledRolePhaseActionTimeRealCompositionResult,
} from './rolePhaseActionTimeRealCompositionBuildDisabledTypes.js';

import type {
  RolePhaseOneShotRealRunnerSkeletonResult,
} from './rolePhaseOneShotRealRunnerSkeletonTypes.js';

export type BuildDisabledRolePhaseOneShotRunnerCompositionStatus =
  | 'stopped_build_disabled'
  | 'blocked_before_build_disabled_boundary'
  | 'composition_consumed';

export type BuildDisabledRolePhaseOneShotRunnerCompositionBlockReason =
  | 'build_disabled_boundary'
  | 'runner_skeleton_blocked'
  | 'composition_consumed';

export interface BuildDisabledRolePhaseOneShotRunnerCompositionResult {
  schemaVersion: 1;

  status:
    BuildDisabledRolePhaseOneShotRunnerCompositionStatus;

  blockReason:
    BuildDisabledRolePhaseOneShotRunnerCompositionBlockReason;

  compositionConsumed: boolean;

  compositionAttempts: number;

  runnerSkeleton:
    RolePhaseOneShotRealRunnerSkeletonResult |
    null;

  actionTimeComposition:
    BuildDisabledRolePhaseActionTimeRealCompositionResult |
    null;

  authorizationPackageAccepted: boolean;

  buildDisabledBoundaryConstructed: boolean;

  buildDisabledBoundaryConsumed: boolean;

  buildDisabledBoundaryAttempts: number;

  actionTimeOrchestratorConstructed: false;

  humanAuthorizationAttempted: false;

  environmentRead: false;

  tokenRead: false;

  connectionAttempted: false;

  gatewayConstructed: false;

  realGuildAccepted: false;

  liveTransportConstructed: false;

  realRunAttemptClaimAcquired: false;

  postAuthorizationAttemptTransportConstructed: false;

  mutationCalls: 0;

  mandatoryStop: true;

  retryAllowed: false;

  rollbackAllowed: false;

  continuationAllowed: false;

  buildEnabled: false;

  executionAllowed: false;

  realTransportAllowed: false;
}
