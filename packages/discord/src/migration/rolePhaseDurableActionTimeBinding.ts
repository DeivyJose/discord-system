import {
  runRolePhaseActionTimeOrchestrator,
} from './rolePhaseActionTimeOrchestrator.js';

import type {
  RolePhaseActionTimeHumanAuthorizer,
  RolePhaseActionTimeSnapshotProvider,
} from './rolePhaseActionTimeAuthorizationTypes.js';

import type {
  RolePhaseActionTimeTransport,
} from './rolePhaseActionTimeOrchestratorTypes.js';

import {
  claimRolePhaseDurableSingleOperationAuthorization,
  verifyRolePhaseDurableSingleOperationClaim,
} from './rolePhaseDurableSingleOperationAuthorization.js';

import type {
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import type {
  RolePhaseDurableActionTimeBindingResult,
} from './rolePhaseDurableActionTimeBindingTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

/*
 * LOCAL/FAKE binding only.
 *
 * Este módulo NO conoce:
 * - discord.js;
 * - Guild;
 * - Client;
 * - login;
 * - token;
 * - process.env;
 * - DiscordJsRolePhaseRoleGateway;
 * - roles.create();
 *
 * Orden obligatorio:
 *
 * 1. validar Session/Plan/Request;
 * 2. adquirir claim durable;
 * 3. comprobar el claim recién persistido;
 * 4. PRE1;
 * 5. autorización humana;
 * 6. PRE2;
 * 7. transport single-use inyectado;
 * 8. POST.
 *
 * Una vez adquirido el claim, cualquier fallo posterior
 * deja la Session consumida. No existe unclaim/rollback.
 */

export async function runRolePhaseDurableActionTimeBinding(
  options: {
    claimsDirectory:
      string;

    session:
      RolePhaseExecutionSessionView;

    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;

    snapshotProvider:
      RolePhaseActionTimeSnapshotProvider;

    humanAuthorizer:
      RolePhaseActionTimeHumanAuthorizer;

    transport:
      RolePhaseActionTimeTransport;

    claimNow?:
      Date;

    actionNow?:
      () => Date;
  },
): Promise<
  RolePhaseDurableActionTimeBindingResult
> {
  /*
   * Sellamos copias locales antes del primer await.
   *
   * Ninguna mutación externa posterior del objeto
   * original puede cambiar lo que se reclama y lo que
   * se entrega después al Action-Time Orchestrator.
   */
  const session =
    structuredClone(
      options.session,
    );

  const plan =
    structuredClone(
      options.plan,
    );

  const request =
    structuredClone(
      options.request,
    );

  /*
   * ======================================================
   * 1. CLAIM DURABLE — ANTES DE PRE1
   * ======================================================
   */
  const durableClaim =
    await claimRolePhaseDurableSingleOperationAuthorization({
      directory:
        options.claimsDirectory,

      session,

      plan,

      request,

      ...(options.claimNow
        ? {
            now:
              options.claimNow,
          }
        : {}),
    });

  if (
    durableClaim.status !==
      'claimed' ||
    !durableClaim.claimed ||
    !durableClaim.claim
  ) {
    return {
      schemaVersion: 1,

      status:
        'blocked_before_claim',

      durableClaim,

      actionTimeResult:
        null,

      claimConsumed:
        false,

      transportAttempts:
        options.transport
          .getAttempts(),

      mutationCalls:
        options.transport
          .getMutationCalls(),

      requiresManualInspection:
        false,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    };
  }

  /*
   * ======================================================
   * 2. POST-CLAIM SELF-VERIFICATION
   * ======================================================
   *
   * Si la representación recién creada no verifica
   * contra Session/Plan/Request exactos, paramos.
   *
   * IMPORTANTE:
   * El claim YA ESTÁ consumido y no se elimina.
   */
  const claimBindingValid =
    verifyRolePhaseDurableSingleOperationClaim(
      durableClaim.claim,
      {
        session,

        plan,

        request,
      },
    );

  if (
    !claimBindingValid
  ) {
    return {
      schemaVersion: 1,

      status:
        'blocked_after_claim',

      durableClaim,

      actionTimeResult:
        null,

      claimConsumed:
        true,

      transportAttempts:
        options.transport
          .getAttempts(),

      mutationCalls:
        options.transport
          .getMutationCalls(),

      requiresManualInspection:
        true,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    };
  }

  /*
   * ======================================================
   * 3. ACTION-TIME ORCHESTRATOR
   * ======================================================
   *
   * El claim durable NO sustituye:
   * - PRE1;
   * - confirmación humana;
   * - PRE2;
   * - drift check;
   * - transport single-use;
   * - POST.
   */
  const actionTimeResult =
    await runRolePhaseActionTimeOrchestrator({
      plan,

      request,

      snapshotProvider:
        options.snapshotProvider,

      humanAuthorizer:
        options.humanAuthorizer,

      transport:
        options.transport,

      ...(options.actionNow
        ? {
            now:
              options.actionNow,
          }
        : {}),
    });

  if (
    actionTimeResult.status ===
      'completed_local'
  ) {
    return {
      schemaVersion: 1,

      status:
        'completed_local',

      durableClaim,

      actionTimeResult,

      claimConsumed:
        true,

      transportAttempts:
        actionTimeResult
          .transportAttempts,

      mutationCalls:
        actionTimeResult
          .mutationCalls,

      requiresManualInspection:
        actionTimeResult
          .requiresManualInspection,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    };
  }

  if (
    actionTimeResult.status ===
      'transport_failed'
  ) {
    return {
      schemaVersion: 1,

      status:
        'transport_failed',

      durableClaim,

      actionTimeResult,

      claimConsumed:
        true,

      transportAttempts:
        actionTimeResult
          .transportAttempts,

      mutationCalls:
        actionTimeResult
          .mutationCalls,

      requiresManualInspection:
        actionTimeResult
          .requiresManualInspection,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    };
  }

  if (
    actionTimeResult.status ===
      'postcondition_failed'
  ) {
    return {
      schemaVersion: 1,

      status:
        'postcondition_failed',

      durableClaim,

      actionTimeResult,

      claimConsumed:
        true,

      transportAttempts:
        actionTimeResult
          .transportAttempts,

      mutationCalls:
        actionTimeResult
          .mutationCalls,

      requiresManualInspection:
        actionTimeResult
          .requiresManualInspection,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    };
  }

  /*
   * blocked_before_transport del Action-Time Orchestrator
   * ocurre DESPUÉS del claim durable.
   *
   * La Session queda consumida deliberadamente.
   */
  return {
    schemaVersion: 1,

    status:
      'blocked_after_claim',

    durableClaim,

    actionTimeResult,

    claimConsumed:
      true,

    transportAttempts:
      actionTimeResult
        .transportAttempts,

    mutationCalls:
      actionTimeResult
        .mutationCalls,

    requiresManualInspection:
      actionTimeResult
        .requiresManualInspection,

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  };
}
