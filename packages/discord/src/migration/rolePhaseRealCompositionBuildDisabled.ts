import {
  BuildDisabledRolePhaseRealTransport,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  BuildDisabledRolePhaseRealCompositionResult,
} from './rolePhaseRealCompositionBuildDisabledTypes.js';

export const ROLE_PHASE_REAL_COMPOSITION_BUILD_ENABLED =
  false as const;

/**
 * Frontera de composición real DELIBERADAMENTE APAGADA.
 *
 * No acepta dependencias externas.
 * No recibe una implementación mutativa.
 * Solo delega al transporte build-disabled ya probado.
 */
export class BuildDisabledRolePhaseRealComposition {
  private readonly transport =
    new BuildDisabledRolePhaseRealTransport();

  execute(
    plan:
      RolePhasePlan,

    request:
      RolePhaseRealTransportRequest,

    now =
      new Date(),
  ): BuildDisabledRolePhaseRealCompositionResult {
    const result =
      this.transport.execute(
        plan,
        request,
        now,
      );

    return {
      schemaVersion: 1,

      status:
        'blocked',

      blockReason:
        result.blockReason,

      buildEnabled:
        ROLE_PHASE_REAL_COMPOSITION_BUILD_ENABLED,

      connectionAttempted:
        false,

      gatewayConstructed:
        false,

      realGuildAccepted:
        false,

      transportConsumed:
        result.transportConsumed,

      transportAttempts:
        result.attempts,

      mutationCalls:
        0,

      requestVerification:
        result.requestVerification,

      executionAllowed:
        false,
    };
  }

  isConsumed():
    boolean {
    return this.transport
      .isConsumed();
  }

  getAttempts():
    number {
    return this.transport
      .getAttempts();
  }

  getMutationCalls():
    0 {
    return this.transport
      .getMutationCalls();
  }
}
