import type {
  BuildDisabledRolePhaseBlockReason,
  RolePhaseRealTransportRequestVerification,
} from './rolePhaseRealTransportBoundaryTypes.js';

export interface BuildDisabledRolePhaseRealCompositionResult {
  schemaVersion: 1;

  status: 'blocked';

  blockReason:
    BuildDisabledRolePhaseBlockReason;

  buildEnabled: false;

  connectionAttempted: false;

  gatewayConstructed: false;

  realGuildAccepted: false;

  transportConsumed: boolean;

  transportAttempts: number;

  mutationCalls: 0;

  requestVerification:
    RolePhaseRealTransportRequestVerification |
    null;

  executionAllowed: false;
}
