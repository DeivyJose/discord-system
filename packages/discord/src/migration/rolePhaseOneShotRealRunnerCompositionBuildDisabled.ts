import {
  BuildDisabledRolePhaseActionTimeRealComposition,
} from './rolePhaseActionTimeRealCompositionBuildDisabled.js';

import type {
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import {
  runRolePhaseOneShotRealRunnerSkeleton,
} from './rolePhaseOneShotRealRunnerSkeleton.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  BuildDisabledRolePhaseOneShotRunnerCompositionResult,
} from './rolePhaseOneShotRealRunnerCompositionBuildDisabledTypes.js';

export const ROLE_PHASE_ONE_SHOT_REAL_RUNNER_COMPOSITION_BUILD_ENABLED =
  false as const;

/*
 * ============================================================
 * ROLE PHASE ONE-SHOT REAL RUNNER COMPOSITION — BUILD DISABLED
 * ============================================================
 *
 * Esta clase describe el ensamblaje futuro SIN aceptar ninguna
 * dependencia capaz de conectarse a Discord.
 *
 * NO acepta:
 * - Client;
 * - Guild;
 * - token;
 * - environment;
 * - snapshot provider;
 * - human authorizer;
 * - RolePhaseRoleGateway;
 * - SingleUseRolePhaseTransport;
 * - callbacks mutativos.
 *
 * El único camino permitido es:
 *
 * Runner Skeleton
 *      ↓
 * Live Authorization Package verificado
 *      ↓
 * Action-Time Real Composition BUILD DISABLED
 *      ↓
 * Real Composition BUILD DISABLED
 *      ↓
 * STOP
 *
 * La composición es single-use desde su PRIMER intento.
 */

export class BuildDisabledRolePhaseOneShotRealRunnerComposition {
  private consumed =
    false;

  private attempts =
    0;

  private boundary:
    BuildDisabledRolePhaseActionTimeRealComposition |
    null =
    null;

  async execute(
    options: {
      claimsDirectory:
        string;

      outputDirectory:
        string;

      session:
        RolePhaseExecutionSessionView;

      plan:
        RolePhasePlan;

      request:
        RolePhaseRealTransportRequest;

      now?:
        Date;
    },
  ): Promise<
    BuildDisabledRolePhaseOneShotRunnerCompositionResult
  > {
    this.attempts +=
      1;

    /*
     * Single-use desde el PRIMER intento.
     */
    if (
      this.consumed
    ) {
      return {
        schemaVersion:
          1,

        status:
          'composition_consumed',

        blockReason:
          'composition_consumed',

        compositionConsumed:
          true,

        compositionAttempts:
          this.attempts,

        runnerSkeleton:
          null,

        actionTimeComposition:
          null,

        authorizationPackageAccepted:
          false,

        buildDisabledBoundaryConstructed:
          this.boundary !==
          null,

        buildDisabledBoundaryConsumed:
          this.boundary
            ?.isConsumed() ??
          false,

        buildDisabledBoundaryAttempts:
          this.boundary
            ?.getAttempts() ??
          0,

        actionTimeOrchestratorConstructed:
          false,

        humanAuthorizationAttempted:
          false,

        environmentRead:
          false,

        tokenRead:
          false,

        connectionAttempted:
          false,

        gatewayConstructed:
          false,

        realGuildAccepted:
          false,

        liveTransportConstructed:
          false,

        realRunAttemptClaimAcquired:
          false,

        postAuthorizationAttemptTransportConstructed:
          false,

        mutationCalls:
          0,

        mandatoryStop:
          true,

        retryAllowed:
          false,

        rollbackAllowed:
          false,

        continuationAllowed:
          false,

        buildEnabled:
          false,

        executionAllowed:
          false,

        realTransportAllowed:
          false,
      };
    }

    this.consumed =
      true;

    /*
     * Sellamos copias antes del primer await.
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
     * 1. ONE-SHOT RUNNER SKELETON
     * ======================================================
     *
     * Revalida:
     * - Session;
     * - Plan;
     * - Request;
     * - durable claim;
     * - Live Authorization Package;
     * - freshness;
     * - bindings.
     *
     * Sigue sin tocar Discord.
     */
    const runnerSkeleton =
      await runRolePhaseOneShotRealRunnerSkeleton({
        claimsDirectory:
          options.claimsDirectory,

        outputDirectory:
          options.outputDirectory,

        session,

        plan,

        request,

        ...(options.now
          ? {
              now:
                options.now,
            }
          : {}),
      });

    const authorizationPackageAccepted =
      runnerSkeleton.status ===
        'stopped_build_disabled' &&
      runnerSkeleton
        .authorizationPackage !==
        null &&
      runnerSkeleton
        .packageVerification
        ?.status ===
        'valid' &&
      runnerSkeleton
        .packageVerification
        .summary
        .valid;

    if (
      !authorizationPackageAccepted
    ) {
      /*
       * No construimos ni siquiera la frontera
       * Action-Time build-disabled cuando el paquete
       * de autorización no pasa.
       */
      return {
        schemaVersion:
          1,

        status:
          'blocked_before_build_disabled_boundary',

        blockReason:
          'runner_skeleton_blocked',

        compositionConsumed:
          true,

        compositionAttempts:
          this.attempts,

        runnerSkeleton,

        actionTimeComposition:
          null,

        authorizationPackageAccepted:
          false,

        buildDisabledBoundaryConstructed:
          false,

        buildDisabledBoundaryConsumed:
          false,

        buildDisabledBoundaryAttempts:
          0,

        actionTimeOrchestratorConstructed:
          false,

        humanAuthorizationAttempted:
          false,

        environmentRead:
          false,

        tokenRead:
          false,

        connectionAttempted:
          false,

        gatewayConstructed:
          false,

        realGuildAccepted:
          false,

        liveTransportConstructed:
          false,

        realRunAttemptClaimAcquired:
          false,

        postAuthorizationAttemptTransportConstructed:
          false,

        mutationCalls:
          0,

        mandatoryStop:
          true,

        retryAllowed:
          false,

        rollbackAllowed:
          false,

        continuationAllowed:
          false,

        buildEnabled:
          false,

        executionAllowed:
          false,

        realTransportAllowed:
          false,
      };
    }

    /*
     * ======================================================
     * 2. ACTION-TIME REAL COMPOSITION — BUILD DISABLED
     * ======================================================
     *
     * Esta frontera NO construye:
     * - Action-Time Orchestrator real;
     * - Human Authorizer;
     * - Guild;
     * - Gateway;
     * - conexión;
     * - transporte live.
     *
     * Internamente solo llega al transporte build-disabled
     * ya existente, que consume el intento y bloquea.
     */
    this.boundary =
      new BuildDisabledRolePhaseActionTimeRealComposition();

    const actionTimeComposition =
      this.boundary.execute(
        plan,
        request,
        options.now ??
          new Date(),
      );

    /*
     * Incluso un request totalmente válido termina aquí.
     */
    return {
      schemaVersion:
        1,

      status:
        'stopped_build_disabled',

      blockReason:
        'build_disabled_boundary',

      compositionConsumed:
        true,

      compositionAttempts:
        this.attempts,

      runnerSkeleton,

      actionTimeComposition,

      authorizationPackageAccepted:
        true,

      buildDisabledBoundaryConstructed:
        true,

      buildDisabledBoundaryConsumed:
        actionTimeComposition
          .transportConsumed,

      buildDisabledBoundaryAttempts:
        actionTimeComposition
          .transportAttempts,

      actionTimeOrchestratorConstructed:
        false,

      humanAuthorizationAttempted:
        false,

      environmentRead:
        false,

      tokenRead:
        false,

      connectionAttempted:
        false,

      gatewayConstructed:
        false,

      realGuildAccepted:
        false,

      liveTransportConstructed:
        false,

      realRunAttemptClaimAcquired:
        false,

      postAuthorizationAttemptTransportConstructed:
        false,

      mutationCalls:
        0,

      mandatoryStop:
        true,

      retryAllowed:
        false,

      rollbackAllowed:
        false,

      continuationAllowed:
        false,

      buildEnabled:
        ROLE_PHASE_ONE_SHOT_REAL_RUNNER_COMPOSITION_BUILD_ENABLED,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    };
  }

  isConsumed():
    boolean {
    return this.consumed;
  }

  getAttempts():
    number {
    return this.attempts;
  }

  getBuildDisabledBoundaryAttempts():
    number {
    return this.boundary
      ?.getAttempts() ??
      0;
  }

  getMutationCalls():
    0 {
    return 0;
  }
}
