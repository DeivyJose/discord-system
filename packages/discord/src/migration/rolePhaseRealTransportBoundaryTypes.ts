export interface RolePhaseRealRolePayload {
  name: string;

  permissions: '0';

  hoist: boolean;

  mentionable: boolean;

  reason: string;
}

export interface RolePhaseRealTransportRequest {
  schemaVersion: 1;

  fingerprintVersion: 1;

  generatedAt: string;

  guildId: string;

  rolePhasePlanFingerprint: string;

  operationId: string;

  blueprintId: string;

  payload:
    RolePhaseRealRolePayload;

  requestFingerprint: string;

  executionAllowed: false;
}

export type RolePhaseRealTransportCheckStatus =
  | 'pass'
  | 'block';

export interface RolePhaseRealTransportCheck {
  id: string;

  status:
    RolePhaseRealTransportCheckStatus;

  details: string;
}

export interface RolePhaseRealTransportRequestVerification {
  schemaVersion: 1;

  verifiedAt: string;

  status:
    | 'valid'
    | 'blocked';

  checks:
    RolePhaseRealTransportCheck[];

  summary: {
    pass: number;

    block: number;

    valid: boolean;
  };

  executionAllowed: false;
}

export type BuildDisabledRolePhaseBlockReason =
  | 'request_invalid'
  | 'build_disabled'
  | 'transport_consumed';

export interface BuildDisabledRolePhaseTransportResult {
  schemaVersion: 1;

  generatedAt: string;

  status: 'blocked';

  blockReason:
    BuildDisabledRolePhaseBlockReason;

  buildEnabled: false;

  transportConsumed: boolean;

  attempts: number;

  mutationCalls: 0;

  requestVerification:
    RolePhaseRealTransportRequestVerification |
    null;

  executionAllowed: false;
}
