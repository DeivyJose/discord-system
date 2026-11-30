import type {
  RolePhaseDurableAuthorizationVerification,
  RolePhaseDurableSingleOperationClaim,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

export type RolePhaseLiveAuthorizationPackageCheckStatus =
  | 'pass'
  | 'block';

export interface RolePhaseLiveAuthorizationPackageCheck {
  id: string;

  status:
    RolePhaseLiveAuthorizationPackageCheckStatus;

  details: string;
}

export interface RolePhaseLiveAuthorizationPackage {
  schemaVersion: 1;

  fingerprintVersion: 1;

  generatedAt: string;

  sessionId: string;

  guildId: string;

  gateFingerprint: string;

  gateEnvelopeFingerprint: string;

  provenanceFingerprint: string;

  approvalReceiptId: string;

  durableClaimFingerprint: string;

  rolePhasePlanFingerprint: string;

  operationId: string;

  blueprintId: string;

  requestFingerprint: string;

  sourceSnapshotCapturedAt: string;

  receiptExpiresAt: string;

  durableClaimedAt: string;

  controls: {
    singleOperation: true;

    continuationAllowed: false;

    buildEnabled: false;

    executionAllowed: false;

    realTransportAllowed: false;
  };

  packageFingerprint: string;
}

export interface RolePhaseLiveAuthorizationPackageVerification {
  schemaVersion: 1;

  verifiedAt: string;

  status:
    | 'valid'
    | 'blocked';

  checks:
    RolePhaseLiveAuthorizationPackageCheck[];

  summary: {
    pass: number;

    block: number;

    valid: boolean;
  };

  executionAllowed: false;

  realTransportAllowed: false;
}

export type RolePhaseLiveAuthorizationPackageBlockReason =
  | 'authorization_invalid'
  | 'claim_marker_missing'
  | 'claim_marker_invalid'
  | 'claim_marker_mismatch'
  | 'claim_chronology_invalid';

export interface RolePhaseLiveAuthorizationPackageBuildResult {
  schemaVersion: 1;

  status:
    | 'ready_build_disabled'
    | 'blocked';

  blockReason:
    RolePhaseLiveAuthorizationPackageBlockReason |
    null;

  authorizationVerification:
    RolePhaseDurableAuthorizationVerification;

  persistedClaim:
    RolePhaseDurableSingleOperationClaim |
    null;

  package:
    RolePhaseLiveAuthorizationPackage |
    null;

  claimMarkerPath:
    string;

  filesystemClaimVerified: boolean;

  buildEnabled: false;

  connectionAttempted: false;

  transportCalls: 0;

  mutationCalls: 0;

  executionAllowed: false;

  realTransportAllowed: false;
}
