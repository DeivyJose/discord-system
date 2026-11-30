import {
  claimRolePhaseDurableRealRunAttempt,
} from './rolePhaseDurableRealRunAttemptClaim.js';

import type {
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import {
  createRolePhaseLiveAuthorizationPackage,
} from './rolePhaseLiveAuthorizationPackage.js';

import {
  BuildDisabledRolePhaseOneShotRealRunnerComposition,
} from './rolePhaseOneShotRealRunnerCompositionBuildDisabled.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhaseRealRunAttemptBindingBuildDisabledResult,
} from './rolePhaseRealRunAttemptBindingBuildDisabledTypes.js';

export const ROLE_PHASE_REAL_RUN_ATTEMPT_BINDING_BUILD_ENABLED =
  false as const;

function failureMessage(
  error:
    unknown,
): string {
  if (
    error instanceof
      Error
  ) {
    return error.message;
  }

  return String(
    error,
  );
}

/*
 * ============================================================
 * ROLE PHASE REAL-RUN ATTEMPT BINDING v1 — BUILD DISABLED
 * ============================================================
 *
 * Orden obligatorio:
 *
 * 1. revalidar Session/Plan/Request + durable auth claim;
 * 2. construir/verificar Live Authorization Package;
 * 3. adquirir Durable Real-Run Attempt Claim;
 * 4. SOLO después construir la composición build-disabled;
 * 5. STOP.
 *
 * Una vez adquirido el Real-Run Attempt Claim:
 *
 * - no retry con la misma Session;
 * - no unclaim;
 * - no rollback automático;
 * - no delete;
 * - un restart encuentra EEXIST y se detiene.
 *
 * Este binding NO acepta:
 *
 * - Discord Client;
 * - Guild;
 * - token;
 * - environment;
 * - gateway;
 * - transporte live;
 * - snapshot provider;
 * - human authorizer;
 * - callbacks mutativos.
 */
export async function runRolePhaseRealRunAttemptBindingBuildDisabled(
  options: {
    authorizationClaimsDirectory:
      string;

    realRunAttemptsDirectory:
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
  RolePhaseRealRunAttemptBindingBuildDisabledResult
> {
  const now =
    options.now ??
    new Date();

  /*
   * Sellamos todo antes del primer await.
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
   * 1. LIVE AUTHORIZATION PACKAGE
   * ======================================================
   *
   * Relee el durable authorization claim existente y
   * revalida freshness. No crea otro authorization claim.
   */
  const packageBuild =
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        options.authorizationClaimsDirectory,

      session,

      plan,

      request,

      now,
    });

  if (
    packageBuild.status !==
      'ready_build_disabled' ||
    !packageBuild.package ||
    !packageBuild.persistedClaim ||
    !packageBuild.filesystemClaimVerified
  ) {
    return {
      schemaVersion:
        1,

      status:
        'blocked_before_attempt_claim',

      blockReason:
        'authorization_package_blocked',

      packageBuild,

      attemptClaim:
        null,

      composition:
        null,

      attemptClaimAcquiredThisRun:
        false,

      sessionOpportunityConsumed:
        false,

      compositionConstructed:
        false,

      failure:
        null,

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

      actionTimeOrchestratorConstructed:
        false,

      humanAuthorizationAttempted:
        false,

      transportCalls:
        0,

      mutationCalls:
        0,

      mandatoryStop:
        true,

      sameSessionRetryAllowed:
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
   * 2. DURABLE REAL-RUN ATTEMPT CLAIM
   * ======================================================
   *
   * Este es el punto irreversible.
   *
   * Después de éxito aquí, la misma Session nunca vuelve
   * a tener otra oportunidad de intento real.
   */
  const attemptClaim =
    await claimRolePhaseDurableRealRunAttempt({
      attemptsDirectory:
        options.realRunAttemptsDirectory,

      session,

      plan,

      request,

      authorizationClaim:
        packageBuild.persistedClaim,

      authorizationPackage:
        packageBuild.package,

      now,
    });

  if (
    attemptClaim.status !==
      'claimed'
  ) {
    const alreadyConsumed =
      attemptClaim
        .blockReason ===
        'already_claimed' ||
      attemptClaim
        .sessionOpportunityConsumed;

    return {
      schemaVersion:
        1,

      status:
        alreadyConsumed
          ? 'blocked_attempt_already_consumed'
          : 'blocked_before_attempt_claim',

      blockReason:
        alreadyConsumed
          ? 'attempt_already_claimed'
          : 'attempt_claim_blocked',

      packageBuild,

      attemptClaim,

      composition:
        null,

      attemptClaimAcquiredThisRun:
        false,

      sessionOpportunityConsumed:
        alreadyConsumed,

      compositionConstructed:
        false,

      failure:
        null,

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

      actionTimeOrchestratorConstructed:
        false,

      humanAuthorizationAttempted:
        false,

      transportCalls:
        0,

      mutationCalls:
        0,

      mandatoryStop:
        true,

      sameSessionRetryAllowed:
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
   * Desde este punto:
   *
   * sessionOpportunityConsumed = true
   *
   * incluso si cualquier operación local posterior falla.
   */

  const composition =
    new BuildDisabledRolePhaseOneShotRealRunnerComposition();

  try {
    /*
     * ====================================================
     * 3. COMPOSICIÓN — TODAVÍA BUILD DISABLED
     * ====================================================
     *
     * La composición volverá a verificar el mismo package.
     * Como usamos exactamente el mismo "now", el package
     * reconstruido queda ligado al mismo fingerprint que
     * acaba de ser sellado por el attempt claim.
     */
    const compositionResult =
      await composition.execute({
        claimsDirectory:
          options.authorizationClaimsDirectory,

        outputDirectory:
          options.outputDirectory,

        session,

        plan,

        request,

        now,
      });

    const stoppedExactlyAtBuildDisabledBoundary =
      compositionResult.status ===
        'stopped_build_disabled' &&
      compositionResult
        .authorizationPackageAccepted &&
      compositionResult
        .buildDisabledBoundaryConstructed &&
      compositionResult
        .mutationCalls ===
        0 &&
      compositionResult
        .connectionAttempted ===
        false &&
      compositionResult
        .gatewayConstructed ===
        false &&
      compositionResult
        .realGuildAccepted ===
        false &&
      compositionResult
        .liveTransportConstructed ===
        false &&
      compositionResult
        .actionTimeOrchestratorConstructed ===
        false &&
      compositionResult
        .humanAuthorizationAttempted ===
        false &&
      compositionResult
        .executionAllowed ===
        false &&
      compositionResult
        .realTransportAllowed ===
        false;

    if (
      !stoppedExactlyAtBuildDisabledBoundary
    ) {
      return {
        schemaVersion:
          1,

        status:
          'blocked_after_attempt_claim',

        blockReason:
          'composition_unexpected_result',

        packageBuild,

        attemptClaim,

        composition:
          compositionResult,

        attemptClaimAcquiredThisRun:
          true,

        sessionOpportunityConsumed:
          true,

        compositionConstructed:
          true,

        failure: {
          stage:
            'composition_build_disabled',

          message:
            'Composition no terminó exactamente en la frontera build-disabled esperada.',
        },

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

        actionTimeOrchestratorConstructed:
          false,

        humanAuthorizationAttempted:
          false,

        transportCalls:
          0,

        mutationCalls:
          0,

        mandatoryStop:
          true,

        sameSessionRetryAllowed:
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

    return {
      schemaVersion:
        1,

      status:
        'stopped_build_disabled',

      blockReason:
        'build_disabled_boundary',

      packageBuild,

      attemptClaim,

      composition:
        compositionResult,

      attemptClaimAcquiredThisRun:
        true,

      sessionOpportunityConsumed:
        true,

      compositionConstructed:
        true,

      failure:
        null,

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

      actionTimeOrchestratorConstructed:
        false,

      humanAuthorizationAttempted:
        false,

      transportCalls:
        0,

      mutationCalls:
        0,

      mandatoryStop:
        true,

      sameSessionRetryAllowed:
        false,

      rollbackAllowed:
        false,

      continuationAllowed:
        false,

      buildEnabled:
        ROLE_PHASE_REAL_RUN_ATTEMPT_BINDING_BUILD_ENABLED,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    };
  } catch (
    error
  ) {
    /*
     * ====================================================
     * POST-CLAIM FAILURE
     * ====================================================
     *
     * El claim NO se libera.
     * El marker NO se borra.
     * La Session NO puede reintentarse.
     */
    return {
      schemaVersion:
        1,

      status:
        'blocked_after_attempt_claim',

      blockReason:
        'composition_failed',

      packageBuild,

      attemptClaim,

      composition:
        null,

      attemptClaimAcquiredThisRun:
        true,

      sessionOpportunityConsumed:
        true,

      compositionConstructed:
        true,

      failure: {
        stage:
          'composition_build_disabled',

        message:
          failureMessage(
            error,
          ),
      },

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

      actionTimeOrchestratorConstructed:
        false,

      humanAuthorizationAttempted:
        false,

      transportCalls:
        0,

      mutationCalls:
        0,

      mandatoryStop:
        true,

      sameSessionRetryAllowed:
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
}
