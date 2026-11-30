import type {
  RolePhaseDurableAuthorizationVerification,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import type {
  RolePhaseLiveAuthorizationPackageVerification,
} from './rolePhaseLiveAuthorizationPackageTypes.js';

export interface RolePhaseDurableRealRunAttemptClaim {
  schemaVersion: 1;

  fingerprintVersion: 1;

  sessionId: string;

  guildId: string;

  gateFingerprint: string;

  gateEnvelopeFingerprint: string;

  provenanceFingerprint: string;

  approvalReceiptId: string;

  durableAuthorizationClaimFingerprint: string;

  rolePhasePlanFingerprint: string;

  operationId: string;

  blueprintId: string;

  requestFingerprint: string;

  liveAuthorizationPackageFingerprint: string;

  authorizationPackageGeneratedAt: string;

  sourceSnapshotCapturedAt: string;

  receiptExpiresAt: string;

  attemptClaimedAt: string;

  controls: {
    singleOperation: true;

    retryAllowed: false;

    rollbackAllowed: false;

    continuationAllowed: false;

    executionAllowed: false;

    realTransportAllowed: false;
  };

  attemptClaimFingerprint: string;
}

export type RolePhaseDurableRealRunAttemptClaimBlockReason =
  | 'authorization_validation_failed'
  | 'package_validation_failed'
  | 'already_claimed';

export interface RolePhaseDurableRealRunAttemptClaimResult {
  schemaVersion: 1;

  status:
    | 'claimed'
    | 'blocked';

  blockReason:
    RolePhaseDurableRealRunAttemptClaimBlockReason |
    null;

  authorizationVerification:
    RolePhaseDurableAuthorizationVerification;

  packageVerification:
    RolePhaseLiveAuthorizationPackageVerification;

  claim:
    RolePhaseDurableRealRunAttemptClaim |
    null;

  markerPath:
    string |
    null;

  claimAcquiredThisRun: boolean;

  sessionOpportunityConsumed: boolean;

  transportCalls: 0;

  mutationCalls: 0;

  executionAllowed: false;

  realTransportAllowed: false;
}
