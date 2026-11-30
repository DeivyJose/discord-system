import type {
  RolePhaseRealTransportRequestVerification,
} from './rolePhaseRealTransportBoundaryTypes.js';

export type RolePhaseDurableAuthorizationCheckStatus =
  | 'pass'
  | 'block';

export interface RolePhaseDurableAuthorizationCheck {
  id: string;

  status:
    RolePhaseDurableAuthorizationCheckStatus;

  details: string;
}

/*
 * Vista estructural mínima de ExecutionSession v6.
 *
 * No intenta reemplazar ExecutionSession.
 * Solamente expresa los campos que este boundary
 * necesita verificar en runtime.
 */
export interface RolePhaseExecutionSessionView {
  schemaVersion: number;

  status: string;

  sessionId: string;

  gateFingerprint: string;

  gateEnvelopeFingerprint: string;

  provenanceFingerprint: string;

  approvalReceiptId: string;

  contentBinding: {
    fingerprintVersion: number;

    matchesGate: boolean;

    expectedGateFingerprint: string;

    recalculatedGateFingerprint: string;

    executionAllowed: boolean;
  };

  provenanceBinding: {
    fingerprintVersion: number;

    matchesGate: boolean;

    expectedProvenanceFingerprint: string;

    recalculatedProvenanceFingerprint: string;

    gateProvenanceFingerprint: string;

    receiptProvenanceFingerprint: string;

    executionAllowed: boolean;
  };

  envelopeBinding: {
    fingerprintVersion: number;

    matchesGate: boolean;

    expectedGateEnvelopeFingerprint: string;

    recalculatedGateEnvelopeFingerprint: string;

    executionAllowed: boolean;
  };

  receiptClaim: {
    schemaVersion: number;

    claimed: boolean;

    sessionId: string;

    receiptId: string;

    gateFingerprint: string;

    gateEnvelopeFingerprint: string;

    provenanceFingerprint: string;

    executionAllowed: boolean;
  } | null;

  checks: Array<{
    status: string;
  }>;

  summary: {
    readyForExecutorDesign: boolean;
  };

  source: {
    receiptExpiresAt: string;

    snapshotCapturedAt: string;
  };

  executionAllowed: boolean;
}

export interface RolePhaseDurableAuthorizationVerification {
  schemaVersion: 1;

  verifiedAt: string;

  status:
    | 'valid'
    | 'blocked';

  checks:
    RolePhaseDurableAuthorizationCheck[];

  requestVerification:
    RolePhaseRealTransportRequestVerification;

  summary: {
    pass: number;

    block: number;

    valid: boolean;
  };

  executionAllowed: false;

  realTransportAllowed: false;
}

export interface RolePhaseDurableSingleOperationClaim {
  schemaVersion: 1;

  fingerprintVersion: 1;

  sessionId: string;

  guildId: string;

  gateFingerprint: string;

  gateEnvelopeFingerprint: string;

  provenanceFingerprint: string;

  approvalReceiptId: string;

  rolePhasePlanFingerprint: string;

  operationId: string;

  blueprintId: string;

  requestFingerprint: string;

  sourceSnapshotCapturedAt: string;

  receiptExpiresAt: string;

  claimedAt: string;

  claimFingerprint: string;

  executionAllowed: false;

  realTransportAllowed: false;
}

export type RolePhaseDurableAuthorizationBlockReason =
  | 'validation_failed'
  | 'already_claimed';

export interface RolePhaseDurableAuthorizationClaimResult {
  schemaVersion: 1;

  status:
    | 'claimed'
    | 'blocked';

  blockReason:
    RolePhaseDurableAuthorizationBlockReason |
    null;

  verification:
    RolePhaseDurableAuthorizationVerification;

  claim:
    RolePhaseDurableSingleOperationClaim |
    null;

  markerPath:
    string |
    null;

  claimed: boolean;

  transportCalls: 0;

  mutationCalls: 0;

  executionAllowed: false;

  realTransportAllowed: false;
}
