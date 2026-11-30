import {
  BuildDisabledRolePhaseRealComposition,
} from './rolePhaseRealCompositionBuildDisabled.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  BuildDisabledRolePhaseActionTimeRealCompositionResult,
} from './rolePhaseActionTimeRealCompositionBuildDisabledTypes.js';

export const ROLE_PHASE_ACTION_TIME_REAL_COMPOSITION_BUILD_ENABLED =
  false as const;

/*
 * Producción deliberadamente NO acepta ninguna
 * dependencia capaz de conectar o mutar Discord.
 *
 * Esta composición solamente conserva la validación
 * del request y delega a la frontera real que ya está
 * build-disabled.
 */
export class BuildDisabledRolePhaseActionTimeRealComposition {
  private readonly composition =
    new BuildDisabledRolePhaseRealComposition();

  execute(
    plan:
      RolePhasePlan,

    request:
      RolePhaseRealTransportRequest,

    now =
      new Date(),
  ): BuildDisabledRolePhaseActionTimeRealCompositionResult {
    const result =
      this.composition.execute(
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
        ROLE_PHASE_ACTION_TIME_REAL_COMPOSITION_BUILD_ENABLED,

      actionTimeOrchestratorConstructed:
        false,

      humanAuthorizationAttempted:
        false,

      connectionAttempted:
        false,

      gatewayConstructed:
        false,

      realGuildAccepted:
        false,

      transportConsumed:
        result.transportConsumed,

      transportAttempts:
        result.transportAttempts,

      mutationCalls:
        0,

      requestVerification:
        result.requestVerification,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    };
  }

  isConsumed():
    boolean {
    return this.composition
      .isConsumed();
  }

  getAttempts():
    number {
    return this.composition
      .getAttempts();
  }

  getMutationCalls():
    0 {
    return 0;
  }
}
