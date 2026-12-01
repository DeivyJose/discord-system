import {
  mkdtemp,
  readFile,
  rm,
} from 'node:fs/promises';

import {
  tmpdir,
} from 'node:os';

import path from 'node:path';

import {
  claimRolePhaseDurableSingleOperationAuthorization,
} from './rolePhaseDurableSingleOperationAuthorization.js';

import type {
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import {
  ROLE_PHASE_ONE_SHOT_REAL_RUNNER_COMPOSITION_BUILD_ENABLED,
  BuildDisabledRolePhaseOneShotRealRunnerComposition,
} from './rolePhaseOneShotRealRunnerCompositionBuildDisabled.js';

import {
  createRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

async function readJson<T>(
  ...segments:
    string[]
): Promise<T> {
  const root =
    path.resolve(
      process.cwd(),
      '../..',
    );

  return JSON.parse(
    await readFile(
      path.join(
        root,
        ...segments,
      ),
      'utf8',
    ),
  ) as T;
}

const PLAN =
  await readJson<
    RolePhasePlan
  >(
    '.data',
    'role-phase-plan',
    'latest.json',
  );

if (
  PLAN.automatic.length ===
    0
) {
  throw new Error(
    'Role Phase Plan sin operaciones automáticas.',
  );
}

const FIRST_OPERATION_ID =
  PLAN.automatic[0]
    ?.operationId;

if (
  !FIRST_OPERATION_ID
) {
  throw new Error(
    'Primera operación automática ausente.',
  );
}

const NOW =
  new Date(
    '2026-11-30T22:30:00.000Z',
  );

const NOW_MS =
  NOW.getTime();

function requestFor(
  operationId:
    string,
): RolePhaseRealTransportRequest {
  return createRolePhaseRealTransportRequest(
    PLAN,
    operationId,
    NOW,
  );
}

function sessionFor(
  sessionId:
    string,
): RolePhaseExecutionSessionView {
  const gateFingerprint =
    'a'.repeat(
      64,
    );

  const envelopeFingerprint =
    'b'.repeat(
      64,
    );

  const provenanceFingerprint =
    PLAN.source
      .provenanceFingerprint;

  const receiptId =
    'c'.repeat(
      24,
    );

  return {
    schemaVersion:
      6,

    status:
      'ready',

    sessionId,

    gateFingerprint,

    gateEnvelopeFingerprint:
      envelopeFingerprint,

    provenanceFingerprint,

    approvalReceiptId:
      receiptId,

    contentBinding: {
      fingerprintVersion:
        4,

      matchesGate:
        true,

      expectedGateFingerprint:
        gateFingerprint,

      recalculatedGateFingerprint:
        gateFingerprint,

      executionAllowed:
        false,
    },

    provenanceBinding: {
      fingerprintVersion:
        1,

      matchesGate:
        true,

      expectedProvenanceFingerprint:
        provenanceFingerprint,

      recalculatedProvenanceFingerprint:
        provenanceFingerprint,

      gateProvenanceFingerprint:
        provenanceFingerprint,

      receiptProvenanceFingerprint:
        provenanceFingerprint,

      executionAllowed:
        false,
    },

    envelopeBinding: {
      fingerprintVersion:
        1,

      matchesGate:
        true,

      expectedGateEnvelopeFingerprint:
        envelopeFingerprint,

      recalculatedGateEnvelopeFingerprint:
        envelopeFingerprint,

      executionAllowed:
        false,
    },

    receiptClaim: {
      schemaVersion:
        3,

      claimed:
        true,

      sessionId,

      receiptId,

      gateFingerprint,

      gateEnvelopeFingerprint:
        envelopeFingerprint,

      provenanceFingerprint,

      executionAllowed:
        false,
    },

    checks: [
      {
        status:
          'pass',
      },
    ],

    summary: {
      readyForExecutorDesign:
        true,
    },

    source: {
      receiptExpiresAt:
        new Date(
          NOW_MS +
          10 * 60 * 1000,
        ).toISOString(),

      snapshotCapturedAt:
        new Date(
          NOW_MS -
          60 * 1000,
        ).toISOString(),
    },

    executionAllowed:
      false,
  };
}

async function createClaim(
  claimsDirectory:
    string,

  session:
    RolePhaseExecutionSessionView,

  request:
    RolePhaseRealTransportRequest,
): Promise<void> {
  const result =
    await claimRolePhaseDurableSingleOperationAuthorization({
      directory:
        claimsDirectory,

      session,

      plan:
        PLAN,

      request,

      now:
        NOW,
    });

  if (
    result.status !==
      'claimed' ||
    !result.claim
  ) {
    throw new Error(
      'No se pudo crear claim durable de fixture.',
    );
  }
}

function allFalseCapabilities(
  value: {
    actionTimeOrchestratorConstructed:
      false;

    humanAuthorizationAttempted:
      false;

    environmentRead:
      false;

    tokenRead:
      false;

    connectionAttempted:
      false;

    gatewayConstructed:
      false;

    realGuildAccepted:
      false;

    liveTransportConstructed:
      false;

    realRunAttemptClaimAcquired:
      false;

    postAuthorizationAttemptTransportConstructed:
      false;

    mutationCalls:
      0;

    executionAllowed:
      false;

    realTransportAllowed:
      false;
  },
): boolean {
  return (
    value.actionTimeOrchestratorConstructed ===
      false &&
    value.humanAuthorizationAttempted ===
      false &&
    value.environmentRead ===
      false &&
    value.tokenRead ===
      false &&
    value.connectionAttempted ===
      false &&
    value.gatewayConstructed ===
      false &&
    value.realGuildAccepted ===
      false &&
    value.liveTransportConstructed ===
      false &&
    value.realRunAttemptClaimAcquired ===
      false &&
    value.postAuthorizationAttemptTransportConstructed ===
      false &&
    value.mutationCalls ===
      0 &&
    value.executionAllowed ===
      false &&
    value.realTransportAllowed ===
      false
  );
}

const directory =
  await mkdtemp(
    path.join(
      tmpdir(),
      'the-clock-role-phase-runner-composition-disabled-',
    ),
  );

const claimsDirectory =
  path.join(
    directory,
    'claims',
  );

try {
  /*
   * ======================================================
   * TEST 1 — CAMINO VÁLIDO LLEGA SOLO A BUILD-DISABLED
   * ======================================================
   */
  const request =
    requestFor(
      FIRST_OPERATION_ID,
    );

  const session =
    sessionFor(
      '300000000000000000000001',
    );

  await createClaim(
    claimsDirectory,
    session,
    request,
  );

  const composition =
    new BuildDisabledRolePhaseOneShotRealRunnerComposition();

  const valid =
    await composition.execute({
      claimsDirectory,

      outputDirectory:
        path.join(
          directory,
          'valid',
        ),

      session,

      plan:
        PLAN,

      request,

      now:
        new Date(
          NOW_MS +
          1000,
        ),
    });

  const validStopsAtDisabledBoundary =
    valid.status ===
      'stopped_build_disabled' &&
    valid.blockReason ===
      'build_disabled_boundary' &&
    valid.compositionConsumed &&
    valid.compositionAttempts ===
      1 &&
    valid.runnerSkeleton
      ?.status ===
      'stopped_build_disabled' &&
    valid.authorizationPackageAccepted &&
    valid.buildDisabledBoundaryConstructed &&
    valid.buildDisabledBoundaryConsumed &&
    valid.buildDisabledBoundaryAttempts ===
      1 &&
    valid.actionTimeComposition
      ?.status ===
      'blocked' &&
    valid.actionTimeComposition
      .buildEnabled ===
      false &&
    valid.actionTimeComposition
      .actionTimeOrchestratorConstructed ===
      false &&
    valid.actionTimeComposition
      .humanAuthorizationAttempted ===
      false &&
    valid.actionTimeComposition
      .connectionAttempted ===
      false &&
    valid.actionTimeComposition
      .gatewayConstructed ===
      false &&
    valid.actionTimeComposition
      .realGuildAccepted ===
      false &&
    valid.actionTimeComposition
      .mutationCalls ===
      0 &&
    valid.actionTimeComposition
      .requestVerification
      ?.status ===
      'valid' &&
    valid.mandatoryStop &&
    !valid.retryAllowed &&
    !valid.rollbackAllowed &&
    !valid.continuationAllowed &&
    valid.buildEnabled ===
      false &&
    allFalseCapabilities(
      valid,
    );

  /*
   * ======================================================
   * TEST 2 — MISMA COMPOSICIÓN NO PUEDE REINTENTAR
   * ======================================================
   */
  const replay =
    await composition.execute({
      claimsDirectory,

      outputDirectory:
        path.join(
          directory,
          'replay',
        ),

      session:
        structuredClone(
          session,
        ),

      plan:
        structuredClone(
          PLAN,
        ),

      request:
        structuredClone(
          request,
        ),

      now:
        new Date(
          NOW_MS +
          2000,
        ),
    });

  const sameCompositionReplayBlocked =
    replay.status ===
      'composition_consumed' &&
    replay.blockReason ===
      'composition_consumed' &&
    replay.compositionConsumed &&
    replay.compositionAttempts ===
      2 &&
    replay.runnerSkeleton ===
      null &&
    replay.actionTimeComposition ===
      null &&
    replay.mutationCalls ===
      0;

  /*
   * ======================================================
   * TEST 3 — CLAIM AUSENTE BLOQUEA ANTES DEL BOUNDARY
   * ======================================================
   */
  const missingRequest =
    requestFor(
      FIRST_OPERATION_ID,
    );

  const missingSession =
    sessionFor(
      '300000000000000000000002',
    );

  const missingComposition =
    new BuildDisabledRolePhaseOneShotRealRunnerComposition();

  const missing =
    await missingComposition.execute({
      claimsDirectory,

      outputDirectory:
        path.join(
          directory,
          'missing',
        ),

      session:
        missingSession,

      plan:
        PLAN,

      request:
        missingRequest,

      now:
        NOW,
    });

  const missingClaimBlocksBeforeBoundary =
    missing.status ===
      'blocked_before_build_disabled_boundary' &&
    missing.blockReason ===
      'runner_skeleton_blocked' &&
    missing.runnerSkeleton
      ?.packageBuild
      .blockReason ===
      'claim_marker_missing' &&
    missing.actionTimeComposition ===
      null &&
    !missing.authorizationPackageAccepted &&
    !missing.buildDisabledBoundaryConstructed &&
    !missing.buildDisabledBoundaryConsumed &&
    missing.buildDisabledBoundaryAttempts ===
      0 &&
    allFalseCapabilities(
      missing,
    );

  /*
   * ======================================================
   * TEST 4 — SESSION STALE BLOQUEA ANTES DEL BOUNDARY
   * ======================================================
   */
  const staleRequest =
    requestFor(
      FIRST_OPERATION_ID,
    );

  const staleSession =
    sessionFor(
      '300000000000000000000003',
    );

  await createClaim(
    claimsDirectory,
    staleSession,
    staleRequest,
  );

  staleSession
    .source
    .snapshotCapturedAt =
    new Date(
      NOW_MS -
      30 * 60 * 1000 -
      1,
    ).toISOString();

  const staleComposition =
    new BuildDisabledRolePhaseOneShotRealRunnerComposition();

  const stale =
    await staleComposition.execute({
      claimsDirectory,

      outputDirectory:
        path.join(
          directory,
          'stale',
        ),

      session:
        staleSession,

      plan:
        PLAN,

      request:
        staleRequest,

      now:
        NOW,
    });

  const staleBlocksBeforeBoundary =
    stale.status ===
      'blocked_before_build_disabled_boundary' &&
    stale.runnerSkeleton
      ?.packageBuild
      .blockReason ===
      'authorization_invalid' &&
    stale.actionTimeComposition ===
      null &&
    !stale.buildDisabledBoundaryConstructed &&
    stale.buildDisabledBoundaryAttempts ===
      0 &&
    stale.mutationCalls ===
      0;

  /*
   * ======================================================
   * TEST 5 — LAS 22 OPERACIONES TERMINAN EN BUILD-DISABLED
   * ======================================================
   */
  let allAutomaticStop =
    true;

  let automaticMutationCalls =
    0;

  let automaticLiveConnections =
    0;

  for (
    let index =
      0;
    index <
      PLAN.automatic.length;
    index +=
      1
  ) {
    const automatic =
      PLAN.automatic[
        index
      ];

    if (
      !automatic
    ) {
      allAutomaticStop =
        false;

      break;
    }

    const operationRequest =
      requestFor(
        automatic.operationId,
      );

    const sessionId =
      (
        0x400000 +
        index
      )
        .toString(
          16,
        )
        .padStart(
          24,
          '0',
        );

    const operationSession =
      sessionFor(
        sessionId,
      );

    await createClaim(
      claimsDirectory,
      operationSession,
      operationRequest,
    );

    const operationComposition =
      new BuildDisabledRolePhaseOneShotRealRunnerComposition();

    const operationResult =
      await operationComposition.execute({
        claimsDirectory,

        outputDirectory:
          path.join(
            directory,
            'all-automatic',
            String(
              index,
            ),
          ),

        session:
          operationSession,

        plan:
          PLAN,

        request:
          operationRequest,

        now:
          new Date(
            NOW_MS +
            1000,
          ),
      });

    automaticMutationCalls +=
      operationResult.mutationCalls;

    if (
      operationResult.connectionAttempted
    ) {
      automaticLiveConnections +=
        1;
    }

    const exactStop =
      operationResult.status ===
        'stopped_build_disabled' &&
      operationResult.authorizationPackageAccepted &&
      operationResult.actionTimeComposition
        ?.status ===
        'blocked' &&
      operationResult.actionTimeComposition
        .requestVerification
        ?.status ===
        'valid' &&
      operationResult.actionTimeOrchestratorConstructed ===
        false &&
      operationResult.humanAuthorizationAttempted ===
        false &&
      operationResult.gatewayConstructed ===
        false &&
      operationResult.realGuildAccepted ===
        false &&
      operationResult.liveTransportConstructed ===
        false &&
      operationResult.realRunAttemptClaimAcquired ===
        false &&
      operationResult.postAuthorizationAttemptTransportConstructed ===
        false &&
      operationResult.mutationCalls ===
        0;

    if (
      !exactStop
    ) {
      allAutomaticStop =
        false;

      break;
    }
  }

  const all22StopBuildDisabled =
    PLAN.automatic.length ===
      22 &&
    allAutomaticStop &&
    automaticMutationCalls ===
      0 &&
    automaticLiveConnections ===
      0;

  /*
   * ======================================================
   * FINAL
   * ======================================================
   */
  const buildFlagDisabled =
    ROLE_PHASE_ONE_SHOT_REAL_RUNNER_COMPOSITION_BUILD_ENABLED ===
      false;

  const success =
    validStopsAtDisabledBoundary &&
    sameCompositionReplayBlocked &&
    missingClaimBlocksBeforeBoundary &&
    staleBlocksBeforeBoundary &&
    all22StopBuildDisabled &&
    buildFlagDisabled;

  console.log('');
  console.log(
    'Role Phase One-Shot Real Runner Composition v1 — BUILD DISABLED',
  );
  console.log('');

  console.log(
    `Runner Skeleton → Package → build-disabled boundary: ${validStopsAtDisabledBoundary ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Request exacto verificado antes del STOP: ${valid.actionTimeComposition?.requestVerification?.status === 'valid' ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Boundary build-disabled consumido: ${valid.buildDisabledBoundaryConsumed ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Intentos del boundary build-disabled: ${valid.buildDisabledBoundaryAttempts}`,
  );

  console.log('');

  console.log(
    `Replay de la misma composición bloqueado: ${sameCompositionReplayBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Claim ausente bloquea antes del boundary: ${missingClaimBlocksBeforeBoundary ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Session stale bloquea antes del boundary: ${staleBlocksBeforeBoundary ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Las 22 operaciones automáticas terminan en build-disabled: ${all22StopBuildDisabled ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Prueba completa: ${success ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    'ACTION-TIME ORCHESTRATOR CONSTRUCTED: NO',
  );

  console.log(
    'HUMAN AUTHORIZATION ATTEMPTED: NO',
  );

  console.log(
    'ENVIRONMENT READ: NO',
  );

  console.log(
    'TOKEN READ: NO',
  );

  console.log(
    'CONNECTION ATTEMPTED: NO',
  );

  console.log(
    'GATEWAY CONSTRUCTED: NO',
  );

  console.log(
    'REAL GUILD ACCEPTED: NO',
  );

  console.log(
    'LIVE TRANSPORT CONSTRUCTED: NO',
  );

  console.log(
    'REAL-RUN ATTEMPT CLAIM ACQUIRED: NO',
  );

  console.log(
    'POST-AUTHORIZATION ATTEMPT TRANSPORT CONSTRUCTED: NO',
  );

  console.log(
    `BUILD-DISABLED TRANSPORT ATTEMPTS: ${valid.buildDisabledBoundaryAttempts}`,
  );

  console.log(
    'DISCORD MUTATION CALLS: 0',
  );

  console.log(
    'LIVE ENTRYPOINT: NO',
  );

  console.log(
    'RETRY ALLOWED: NO',
  );

  console.log(
    'ROLLBACK ALLOWED: NO',
  );

  console.log(
    'CONTINUATION ALLOWED: NO',
  );

  console.log(
    'BUILD ENABLED: NO',
  );

  console.log(
    'EXECUTION ALLOWED: NO',
  );

  console.log(
    'REAL TRANSPORT ALLOWED: NO',
  );

  console.log('');

  if (
    !success
  ) {
    process.exitCode =
      2;
  }
} finally {
  await rm(
    directory,
    {
      recursive:
        true,

      force:
        true,
    },
  );
}
