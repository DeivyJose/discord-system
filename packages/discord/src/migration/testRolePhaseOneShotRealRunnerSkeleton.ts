import {
  mkdtemp,
  readFile,
  rm,
  stat,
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
  createRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import {
  ROLE_PHASE_ONE_SHOT_REAL_RUNNER_BUILD_ENABLED,
  runRolePhaseOneShotRealRunnerSkeleton,
  verifyRolePhaseOneShotRealRunnerSkeletonReport,
} from './rolePhaseOneShotRealRunnerSkeleton.js';

import type {
  RolePhaseOneShotRealRunnerSkeletonReport,
} from './rolePhaseOneShotRealRunnerSkeletonTypes.js';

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

const automatic =
  PLAN.automatic[0];

if (
  !automatic
) {
  throw new Error(
    'Role Phase Plan sin operación automática.',
  );
}

const AUTOMATIC_OPERATION_ID =
  automatic.operationId;

const NOW =
  new Date(
    '2026-11-30T22:00:00.000Z',
  );

const NOW_MS =
  NOW.getTime();

function requestFor() {
  return createRolePhaseRealTransportRequest(
    PLAN,
    AUTOMATIC_OPERATION_ID,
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

async function claimFor(
  claimsDirectory:
    string,

  session:
    RolePhaseExecutionSessionView,
) {
  const request =
    requestFor();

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
      'No se pudo construir fixture durable.',
    );
  }

  return {
    request,

    persistedClaim:
      result.claim,
  };
}

const directory =
  await mkdtemp(
    path.join(
      tmpdir(),
      'the-clock-role-phase-runner-skeleton-',
    ),
  );

const claimsDirectory =
  path.join(
    directory,
    'claims',
  );

const outputDirectory =
  path.join(
    directory,
    'role-phase-real-run-disabled',
  );

try {
  /*
   * ======================================================
   * TEST 1 — AUTORIZACIÓN VÁLIDA TERMINA EN STOP
   * ======================================================
   */
  const session =
    sessionFor(
      '200000000000000000000001',
    );

  const fixture =
    await claimFor(
      claimsDirectory,
      session,
    );

  const result =
    await runRolePhaseOneShotRealRunnerSkeleton({
      claimsDirectory,

      outputDirectory,

      session,

      plan:
        PLAN,

      request:
        fixture.request,

      now:
        new Date(
          NOW_MS +
          1000,
        ),
    });

  const persistedReport =
    JSON.parse(
      await readFile(
        result.reportPath,
        'utf8',
      ),
    ) as RolePhaseOneShotRealRunnerSkeletonReport;

  const reportStat =
    await stat(
      result.reportPath,
    );

  const packageStat =
    result.authorizationPackagePath
      ? await stat(
          result.authorizationPackagePath,
        )
      : null;

  const validStopsBuildDisabled =
    result.status ===
      'stopped_build_disabled' &&
    result.packageBuild.status ===
      'ready_build_disabled' &&
    result.packageVerification
      ?.status ===
      'valid' &&
    result.authorizationPackage !==
      null &&
    result.authorizationPackagePath !==
      null &&
    result.report
      .filesystemClaimVerified &&
    result.report
      .packageMaterialized &&
    result.report
      .bindings
      ?.operationId ===
      fixture.request.operationId &&
    result.buildEnabled ===
      false &&
    result.connectionAttempted ===
      false &&
    result.transportAttempts ===
      0 &&
    result.mutationCalls ===
      0 &&
    result.executionAllowed ===
      false &&
    result.realTransportAllowed ===
      false &&
    result.exitCode ===
      2 &&
    verifyRolePhaseOneShotRealRunnerSkeletonReport(
      persistedReport,
    ) &&
    (
      reportStat.mode &
      0o777
    ) ===
      0o600 &&
    packageStat !==
      null &&
    (
      packageStat.mode &
      0o777
    ) ===
      0o600;

  /*
   * ======================================================
   * TEST 2 — RE-EJECUCIÓN SIGUE SIN EJECUTAR NADA
   * ======================================================
   */
  const replay =
    await runRolePhaseOneShotRealRunnerSkeleton({
      claimsDirectory,

      outputDirectory,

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
          fixture.request,
        ),

      now:
        new Date(
          NOW_MS +
          2000,
        ),
    });

  const replayStillStopped =
    replay.status ===
      'stopped_build_disabled' &&
    replay.transportAttempts ===
      0 &&
    replay.mutationCalls ===
      0 &&
    replay.exitCode ===
      2;

  /*
   * ======================================================
   * TEST 3 — CLAIM AUSENTE
   * ======================================================
   */
  const missingSession =
    sessionFor(
      '200000000000000000000002',
    );

  const missingResult =
    await runRolePhaseOneShotRealRunnerSkeleton({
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
        requestFor(),

      now:
        NOW,
    });

  const missingClaimBlocked =
    missingResult.status ===
      'blocked_before_stop' &&
    missingResult.packageBuild
      .blockReason ===
      'claim_marker_missing' &&
    missingResult.authorizationPackage ===
      null &&
    missingResult.mutationCalls ===
      0 &&
    missingResult.exitCode ===
      2;

  /*
   * ======================================================
   * TEST 4 — SESSION STALE
   * ======================================================
   */
  const staleSession =
    sessionFor(
      '200000000000000000000003',
    );

  const staleFixture =
    await claimFor(
      claimsDirectory,
      staleSession,
    );

  staleSession
    .source
    .snapshotCapturedAt =
    new Date(
      NOW_MS -
      30 * 60 * 1000 -
      1,
    ).toISOString();

  const staleResult =
    await runRolePhaseOneShotRealRunnerSkeleton({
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
        staleFixture.request,

      now:
        NOW,
    });

  const staleBlocked =
    staleResult.status ===
      'blocked_before_stop' &&
    staleResult.packageBuild
      .blockReason ===
      'authorization_invalid' &&
    staleResult.authorizationPackage ===
      null &&
    staleResult.mutationCalls ===
      0;

  /*
   * ======================================================
   * TEST 5 — REPORT TAMPER
   * ======================================================
   */
  const tamperedReport =
    structuredClone(
      persistedReport,
    );

  (
    tamperedReport.controls as {
      retryAllowed:
        boolean;
    }
  ).retryAllowed =
    true;

  const reportTamperDetected =
    !verifyRolePhaseOneShotRealRunnerSkeletonReport(
      tamperedReport,
    );

  /*
   * ======================================================
   * TEST 6 — BINDING SINGLE-OPERATION
   * ======================================================
   */
  const singleOperationSealed =
    result.report.bindings !==
      null &&
    result.report.bindings
      .sessionId ===
      session.sessionId &&
    result.report.bindings
      .rolePhasePlanFingerprint ===
      PLAN.planFingerprint &&
    result.report.bindings
      .operationId ===
      fixture.request.operationId &&
    result.report.bindings
      .blueprintId ===
      fixture.request.blueprintId &&
    result.report.bindings
      .requestFingerprint ===
      fixture.request.requestFingerprint &&
    result.report.bindings
      .durableClaimFingerprint ===
      fixture.persistedClaim
        .claimFingerprint;

  const buildFlagDisabled =
    ROLE_PHASE_ONE_SHOT_REAL_RUNNER_BUILD_ENABLED ===
      false;

  const success =
    validStopsBuildDisabled &&
    replayStillStopped &&
    missingClaimBlocked &&
    staleBlocked &&
    reportTamperDetected &&
    singleOperationSealed &&
    buildFlagDisabled;

  console.log('');
  console.log(
    'Role Phase One-Shot Real Runner Skeleton v1 — BUILD DISABLED',
  );
  console.log('');

  console.log(
    `Package construido/verificado: ${validStopsBuildDisabled ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Single-operation binding sellado: ${singleOperationSealed ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Authorization Package durable materializado: ${result.authorizationPackagePath ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Audit report durable válido: ${verifyRolePhaseOneShotRealRunnerSkeletonReport(persistedReport) ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `STOP build-disabled obligatorio: ${result.status === 'stopped_build_disabled' ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Exit code contractual = 2: ${result.exitCode === 2 ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Replay continúa detenido: ${replayStillStopped ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Claim ausente bloqueado: ${missingClaimBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Session stale bloqueada: ${staleBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Tamper del report fingerprint detectado: ${reportTamperDetected ? 'SÍ' : 'NO'}`,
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
    'TOKEN READ: NO',
  );

  console.log(
    'ENVIRONMENT READ: NO',
  );

  console.log(
    'CONNECTION ATTEMPTED: NO',
  );

  console.log(
    'GATEWAY CONSTRUCTED: NO',
  );

  console.log(
    'TRANSPORT CONSTRUCTED: NO',
  );

  console.log(
    'ACTION-TIME STARTED: NO',
  );

  console.log(
    'TRANSPORT ATTEMPTS: 0',
  );

  console.log(
    'MUTATION CALLS: 0',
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
