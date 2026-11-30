import {
  access,
  mkdtemp,
  readFile,
  rm,
  writeFile,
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

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import {
  createRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import {
  ROLE_PHASE_REAL_RUN_ATTEMPT_BINDING_BUILD_ENABLED,
  runRolePhaseRealRunAttemptBindingBuildDisabled,
} from './rolePhaseRealRunAttemptBindingBuildDisabled.js';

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

async function exists(
  filePath:
    string,
): Promise<boolean> {
  try {
    await access(
      filePath,
    );

    return true;
  } catch (
    error
  ) {
    const code =
      (
        error as
          NodeJS.ErrnoException
      ).code;

    if (
      code ===
        'ENOENT'
    ) {
      return false;
    }

    throw error;
  }
}

const PLAN =
  await readJson<
    RolePhasePlan
  >(
    '.data',
    'role-phase-plan',
    'latest.json',
  );

const automatic =
  PLAN.automatic[0];

if (
  !automatic
) {
  throw new Error(
    'Role Phase Plan sin operación automática.',
  );
}

const OPERATION_ID =
  automatic.operationId;

const NOW =
  new Date(
    '2026-11-30T23:30:00.000Z',
  );

const NOW_MS =
  NOW.getTime();

function requestFor():
  RolePhaseRealTransportRequest {
  return createRolePhaseRealTransportRequest(
    PLAN,
    OPERATION_ID,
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

  const gateEnvelopeFingerprint =
    'b'.repeat(
      64,
    );

  const provenanceFingerprint =
    PLAN.source
      .provenanceFingerprint;

  const approvalReceiptId =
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

    gateEnvelopeFingerprint,

    provenanceFingerprint,

    approvalReceiptId,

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
        gateEnvelopeFingerprint,

      recalculatedGateEnvelopeFingerprint:
        gateEnvelopeFingerprint,

      executionAllowed:
        false,
    },

    receiptClaim: {
      schemaVersion:
        3,

      claimed:
        true,

      sessionId,

      receiptId:
        approvalReceiptId,

      gateFingerprint,

      gateEnvelopeFingerprint,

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
      snapshotCapturedAt:
        new Date(
          NOW_MS -
          60 * 1000,
        ).toISOString(),

      receiptExpiresAt:
        new Date(
          NOW_MS +
          10 * 60 * 1000,
        ).toISOString(),
    },

    executionAllowed:
      false,
  };
}

async function authorizationFixture(
  root:
    string,

  sessionId:
    string,
) {
  const authorizationClaimsDirectory =
    path.join(
      root,
      'authorization-claims',
    );

  const session =
    sessionFor(
      sessionId,
    );

  const request =
    requestFor();

  const authorizationClaim =
    await claimRolePhaseDurableSingleOperationAuthorization({
      directory:
        authorizationClaimsDirectory,

      session,

      plan:
        PLAN,

      request,

      now:
        NOW,
    });

  if (
    authorizationClaim.status !==
      'claimed' ||
    !authorizationClaim.claim
  ) {
    throw new Error(
      'No se pudo adquirir authorization claim del fixture.',
    );
  }

  return {
    authorizationClaimsDirectory,

    session,

    request,
  };
}

const root =
  await mkdtemp(
    path.join(
      tmpdir(),
      'the-clock-real-run-attempt-binding-disabled-',
    ),
  );

const realRunAttemptsDirectory =
  path.join(
    root,
    'real-run-attempts',
  );

try {
  /*
   * ======================================================
   * TEST 1 — ORDEN CORRECTO + STOP BUILD-DISABLED
   * ======================================================
   */
  const validFixture =
    await authorizationFixture(
      root,
      '600000000000000000000001',
    );

  const valid =
    await runRolePhaseRealRunAttemptBindingBuildDisabled({
      authorizationClaimsDirectory:
        validFixture
          .authorizationClaimsDirectory,

      realRunAttemptsDirectory,

      outputDirectory:
        path.join(
          root,
          'valid-output',
        ),

      session:
        validFixture.session,

      plan:
        PLAN,

      request:
        validFixture.request,

      now:
        new Date(
          NOW_MS +
          1000,
        ),
    });

  const validOrderAndStop =
    valid.status ===
      'stopped_build_disabled' &&
    valid.blockReason ===
      'build_disabled_boundary' &&
    valid.packageBuild.status ===
      'ready_build_disabled' &&
    valid.attemptClaim
      ?.status ===
      'claimed' &&
    valid.attemptClaimAcquiredThisRun &&
    valid.sessionOpportunityConsumed &&
    valid.compositionConstructed &&
    valid.composition
      ?.status ===
      'stopped_build_disabled' &&
    valid.composition
      .authorizationPackageAccepted &&
    valid.composition
      .mutationCalls ===
      0 &&
    valid.failure ===
      null &&
    valid.environmentRead ===
      false &&
    valid.tokenRead ===
      false &&
    valid.connectionAttempted ===
      false &&
    valid.gatewayConstructed ===
      false &&
    valid.realGuildAccepted ===
      false &&
    valid.liveTransportConstructed ===
      false &&
    valid.actionTimeOrchestratorConstructed ===
      false &&
    valid.humanAuthorizationAttempted ===
      false &&
    valid.transportCalls ===
      0 &&
    valid.mutationCalls ===
      0 &&
    valid.mandatoryStop &&
    !valid.sameSessionRetryAllowed &&
    !valid.rollbackAllowed &&
    !valid.continuationAllowed &&
    valid.buildEnabled ===
      false &&
    valid.executionAllowed ===
      false &&
    valid.realTransportAllowed ===
      false;

  /*
   * ======================================================
   * TEST 2 — RESTART DESPUÉS DE SUCCESS NO CONSTRUYE COMPOSITION
   * ======================================================
   */
  const replay =
    await runRolePhaseRealRunAttemptBindingBuildDisabled({
      authorizationClaimsDirectory:
        validFixture
          .authorizationClaimsDirectory,

      realRunAttemptsDirectory,

      outputDirectory:
        path.join(
          root,
          'replay-output',
        ),

      session:
        structuredClone(
          validFixture.session,
        ),

      plan:
        structuredClone(
          PLAN,
        ),

      request:
        structuredClone(
          validFixture.request,
        ),

      now:
        new Date(
          NOW_MS +
          2000,
        ),
    });

  const restartBlockedBeforeComposition =
    replay.status ===
      'blocked_attempt_already_consumed' &&
    replay.blockReason ===
      'attempt_already_claimed' &&
    replay.attemptClaim
      ?.blockReason ===
      'already_claimed' &&
    !replay.attemptClaimAcquiredThisRun &&
    replay.sessionOpportunityConsumed &&
    !replay.compositionConstructed &&
    replay.composition ===
      null &&
    replay.mutationCalls ===
      0;

  /*
   * ======================================================
   * TEST 3 — AUTHORIZATION CLAIM AUSENTE
   * ======================================================
   */
  const missingSession =
    sessionFor(
      '600000000000000000000002',
    );

  const missingRequest =
    requestFor();

  const missing =
    await runRolePhaseRealRunAttemptBindingBuildDisabled({
      authorizationClaimsDirectory:
        validFixture
          .authorizationClaimsDirectory,

      realRunAttemptsDirectory,

      outputDirectory:
        path.join(
          root,
          'missing-output',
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

  const missingAttemptMarker =
    path.join(
      realRunAttemptsDirectory,
      `${missingSession.sessionId}.json`,
    );

  const missingBlockedBeforeAttempt =
    missing.status ===
      'blocked_before_attempt_claim' &&
    missing.blockReason ===
      'authorization_package_blocked' &&
    missing.packageBuild
      .blockReason ===
      'claim_marker_missing' &&
    missing.attemptClaim ===
      null &&
    !missing.sessionOpportunityConsumed &&
    !missing.compositionConstructed &&
    !await exists(
      missingAttemptMarker,
    );

  /*
   * ======================================================
   * TEST 4 — STALE BLOQUEA ANTES DE ATTEMPT CLAIM
   * ======================================================
   */
  const staleFixture =
    await authorizationFixture(
      root,
      '600000000000000000000003',
    );

  staleFixture.session
    .source
    .snapshotCapturedAt =
    new Date(
      NOW_MS -
      30 * 60 * 1000 -
      1,
    ).toISOString();

  const stale =
    await runRolePhaseRealRunAttemptBindingBuildDisabled({
      authorizationClaimsDirectory:
        staleFixture
          .authorizationClaimsDirectory,

      realRunAttemptsDirectory,

      outputDirectory:
        path.join(
          root,
          'stale-output',
        ),

      session:
        staleFixture.session,

      plan:
        PLAN,

      request:
        staleFixture.request,

      now:
        NOW,
    });

  const staleAttemptMarker =
    path.join(
      realRunAttemptsDirectory,
      `${staleFixture.session.sessionId}.json`,
    );

  const staleBlockedBeforeAttempt =
    stale.status ===
      'blocked_before_attempt_claim' &&
    stale.packageBuild
      .blockReason ===
      'authorization_invalid' &&
    stale.attemptClaim ===
      null &&
    !stale.sessionOpportunityConsumed &&
    !stale.compositionConstructed &&
    !await exists(
      staleAttemptMarker,
    );

  /*
   * ======================================================
   * TEST 5 — FALLO LOCAL POST-CLAIM CONSUME SESSION
   * ======================================================
   *
   * Usamos como outputDirectory un archivo regular.
   * El Runner Skeleton intentará crear:
   *
   *   <archivo>/packages/...
   *
   * y fallará localmente.
   *
   * El Real-Run Attempt Claim ya debe existir para entonces.
   */
  const failureFixture =
    await authorizationFixture(
      root,
      '600000000000000000000004',
    );

  const invalidOutputDirectory =
    path.join(
      root,
      'not-a-directory',
    );

  await writeFile(
    invalidOutputDirectory,
    'BLOCK DIRECTORY CREATION\n',
    'utf8',
  );

  const postClaimFailure =
    await runRolePhaseRealRunAttemptBindingBuildDisabled({
      authorizationClaimsDirectory:
        failureFixture
          .authorizationClaimsDirectory,

      realRunAttemptsDirectory,

      outputDirectory:
        invalidOutputDirectory,

      session:
        failureFixture.session,

      plan:
        PLAN,

      request:
        failureFixture.request,

      now:
        new Date(
          NOW_MS +
          1000,
        ),
    });

  const failureAttemptMarker =
    path.join(
      realRunAttemptsDirectory,
      `${failureFixture.session.sessionId}.json`,
    );

  const postClaimFailureConsumed =
    postClaimFailure.status ===
      'blocked_after_attempt_claim' &&
    postClaimFailure.blockReason ===
      'composition_failed' &&
    postClaimFailure.attemptClaim
      ?.status ===
      'claimed' &&
    postClaimFailure.attemptClaimAcquiredThisRun &&
    postClaimFailure.sessionOpportunityConsumed &&
    postClaimFailure.compositionConstructed &&
    postClaimFailure.composition ===
      null &&
    postClaimFailure.failure
      ?.stage ===
      'composition_build_disabled' &&
    await exists(
      failureAttemptMarker,
    ) &&
    postClaimFailure.mutationCalls ===
      0;

  /*
   * ======================================================
   * TEST 6 — RESTART DESPUÉS DEL FALLO POST-CLAIM
   * ======================================================
   */
  const failureReplay =
    await runRolePhaseRealRunAttemptBindingBuildDisabled({
      authorizationClaimsDirectory:
        failureFixture
          .authorizationClaimsDirectory,

      realRunAttemptsDirectory,

      outputDirectory:
        path.join(
          root,
          'good-after-failure',
        ),

      session:
        structuredClone(
          failureFixture.session,
        ),

      plan:
        structuredClone(
          PLAN,
        ),

      request:
        structuredClone(
          failureFixture.request,
        ),

      now:
        new Date(
          NOW_MS +
          2000,
        ),
    });

  const failureReplayBlocked =
    failureReplay.status ===
      'blocked_attempt_already_consumed' &&
    failureReplay.blockReason ===
      'attempt_already_claimed' &&
    failureReplay.attemptClaim
      ?.blockReason ===
      'already_claimed' &&
    failureReplay.sessionOpportunityConsumed &&
    !failureReplay.attemptClaimAcquiredThisRun &&
    !failureReplay.compositionConstructed &&
    failureReplay.composition ===
      null &&
    failureReplay.mutationCalls ===
      0;

  /*
   * ======================================================
   * TEST 7 — BUILD FLAG
   * ======================================================
   */
  const buildFlagDisabled =
    ROLE_PHASE_REAL_RUN_ATTEMPT_BINDING_BUILD_ENABLED ===
      false;

  const success =
    validOrderAndStop &&
    restartBlockedBeforeComposition &&
    missingBlockedBeforeAttempt &&
    staleBlockedBeforeAttempt &&
    postClaimFailureConsumed &&
    failureReplayBlocked &&
    buildFlagDisabled;

  console.log('');
  console.log(
    'Role Phase Real-Run Attempt Binding v1 — BUILD DISABLED',
  );
  console.log('');

  console.log(
    `Package → Attempt Claim → Composition → STOP: ${validOrderAndStop ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Attempt Claim adquirido antes de construir composition: ${valid.attemptClaimAcquiredThisRun && valid.compositionConstructed ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Restart después de success bloqueado antes de composition: ${restartBlockedBeforeComposition ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Authorization claim ausente bloquea antes del attempt: ${missingBlockedBeforeAttempt ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Session stale bloquea antes del attempt: ${staleBlockedBeforeAttempt ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Fallo local post-claim conserva Session consumida: ${postClaimFailureConsumed ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Restart post-fallo bloqueado antes de composition: ${failureReplayBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Build flag disabled: ${buildFlagDisabled ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Prueba completa: ${success ? 'SÍ' : 'NO'}`,
  );

  console.log('');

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
    'ACTION-TIME ORCHESTRATOR CONSTRUCTED: NO',
  );

  console.log(
    'HUMAN AUTHORIZATION ATTEMPTED: NO',
  );

  console.log(
    'TRANSPORT CALLS: 0',
  );

  console.log(
    'MUTATION CALLS: 0',
  );

  console.log(
    'SAME SESSION RETRY: NO',
  );

  console.log(
    'ROLLBACK: NO',
  );

  console.log(
    'CONTINUATION: NO',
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
    root,
    {
      recursive:
        true,

      force:
        true,
    },
  );
}
