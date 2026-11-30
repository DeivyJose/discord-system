import type {
  RolePhaseDurableRealRunAttemptClaimResult,
} from './rolePhaseDurableRealRunAttemptClaimTypes.js';

import type {
  RolePhaseLiveAuthorizationPackageBuildResult,
} from './rolePhaseLiveAuthorizationPackageTypes.js';

import type {
  BuildDisabledRolePhaseOneShotRunnerCompositionResult,
} from './rolePhaseOneShotRealRunnerCompositionBuildDisabledTypes.js';

export type RolePhaseRealRunAttemptBindingBuildDisabledStatus =
  | 'blocked_before_attempt_claim'
  | 'blocked_attempt_already_consumed'
  | 'blocked_after_attempt_claim'
  | 'stopped_build_disabled';

export type RolePhaseRealRunAttemptBindingBuildDisabledBlockReason =
  | 'authorization_package_blocked'
  | 'attempt_claim_blocked'
  | 'attempt_already_claimed'
  | 'composition_failed'
  | 'composition_unexpected_result'
  | 'build_disabled_boundary';

export interface RolePhaseRealRunAttemptBindingFailure {
  stage:
    'composition_build_disabled';

  message: string;
}

export interface RolePhaseRealRunAttemptBindingBuildDisabledResult {
  schemaVersion: 1;

  status:
    RolePhaseRealRunAttemptBindingBuildDisabledStatus;

  blockReason:
    RolePhaseRealRunAttemptBindingBuildDisabledBlockReason;

  packageBuild:
    RolePhaseLiveAuthorizationPackageBuildResult;

  attemptClaim:
    RolePhaseDurableRealRunAttemptClaimResult |
    null;

  composition:
    BuildDisabledRolePhaseOneShotRunnerCompositionResult |
    null;

  attemptClaimAcquiredThisRun: boolean;

  sessionOpportunityConsumed: boolean;

  compositionConstructed: boolean;

  failure:
    RolePhaseRealRunAttemptBindingFailure |
    null;

  environmentRead: false;

  tokenRead: false;

  connectionAttempted: false;

  gatewayConstructed: false;

  realGuildAccepted: false;

  liveTransportConstructed: false;

  actionTimeOrchestratorConstructed: false;

  humanAuthorizationAttempted: false;

  transportCalls: 0;

  mutationCalls: 0;

  mandatoryStop: true;

  sameSessionRetryAllowed: false;

  rollbackAllowed: false;

  continuationAllowed: false;

  buildEnabled: false;

  executionAllowed: false;

  realTransportAllowed: false;
}
