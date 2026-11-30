import type {
  RolePhaseDurableAuthorizationVerification,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import type {
  LiveDriftVerification,
} from './liveDriftTypes.js';

export type RolePhaseLiveReadOnlyPreflightCheckStatus =
  | 'pass'
  | 'block';

export interface RolePhaseLiveReadOnlyPreflightCheck {
  id: string;

  status:
    RolePhaseLiveReadOnlyPreflightCheckStatus;

  details: string;
}

export interface RolePhaseLiveReadOnlyBotObservation {
  id: string;

  highestRoleId: string;

  highestRoleName: string;

  highestRolePosition: number;

  administrator: boolean;

  manageRoles: boolean;
}

export interface RolePhaseLiveReadOnlyTargetObservation {
  name: string;

  exactMatchCount: number;

  exactMatchRoleIds: string[];

  absent: boolean;

  duplicateDetected: boolean;
}

export interface RolePhaseLiveReadOnlyPreflightResult {
  schemaVersion: 1;

  generatedAt: string;

  mode:
    'role_phase_live_read_only_preflight';

  status:
    | 'ready_read_only'
    | 'blocked';

  guildId: string;

  operationId: string;

  blueprintId: string;

  requestFingerprint: string;

  rolePhasePlanFingerprint: string;

  authorizedSnapshotCapturedAt: string;

  liveSnapshotCapturedAt:
    string |
    null;

  authorizationVerification:
    RolePhaseDurableAuthorizationVerification;

  drift:
    LiveDriftVerification |
    null;

  bot:
    RolePhaseLiveReadOnlyBotObservation;

  target:
    RolePhaseLiveReadOnlyTargetObservation;

  checks:
    RolePhaseLiveReadOnlyPreflightCheck[];

  summary: {
    pass: number;

    block: number;

    valid: boolean;

    noStructuralDrift: boolean;

    targetAbsent: boolean;

    manageRolesSafe: boolean;

    hierarchySafe: boolean;
  };

  readOnly: true;

  realRunAttemptClaimConsumed: false;

  transportConstructed: false;

  transportCalls: 0;

  mutationCalls: 0;

  executionAllowed: false;

  realTransportAllowed: false;
}
