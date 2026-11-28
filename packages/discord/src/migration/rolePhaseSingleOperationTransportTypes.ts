import type {
  RolePhaseObservedRole,
} from './rolePhaseRoleGatewayTypes.js';

import type {
  RolePhaseRealRolePayload,
} from './rolePhaseRealTransportBoundaryTypes.js';

export type SingleUseRolePhaseTransportErrorCode =
  | 'ROLE_PHASE_TRANSPORT_SINGLE_USE_CONSUMED'
  | 'ROLE_PHASE_TRANSPORT_REQUEST_REJECTED'
  | 'ROLE_PHASE_TRANSPORT_GUILD_MISMATCH'
  | 'ROLE_PHASE_TRANSPORT_MANAGE_ROLES_REQUIRED'
  | 'ROLE_PHASE_TRANSPORT_TARGET_EXISTS'
  | 'ROLE_PHASE_TRANSPORT_CREATE_FAILED'
  | 'ROLE_PHASE_TRANSPORT_POSTCONDITION_FAILED';

export interface SingleUseRolePhaseTransportResult {
  schemaVersion: 1;

  status: 'applied';

  guildId: string;

  operationId: string;

  blueprintId: string;

  rolePhasePlanFingerprint: string;

  requestFingerprint: string;

  actualId: string;

  payload:
    RolePhaseRealRolePayload;

  observed:
    RolePhaseObservedRole;

  attempts: 1;

  mutationCalls: 1;

  executionAllowed: false;
}
