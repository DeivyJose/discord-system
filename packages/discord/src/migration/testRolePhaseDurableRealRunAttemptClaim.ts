import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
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

import {
  createRolePhaseLiveAuthorizationPackage,
} from './rolePhaseLiveAuthorizationPackage.js';

import type {
  RolePhaseLiveAuthorizationPackage,
} from './rolePhaseLiveAuthorizationPackageTypes.js';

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
  claimRolePhaseDurableRealRunAttempt,
  verifyRolePhaseDurableRealRunAttemptClaim,
} from './rolePhaseDurableRealRunAttemptClaim.js';

import type {
  RolePhaseDurableRealRunAttemptClaim,
} from './rolePhaseDurableRealRunAttemptClaimTypes.js';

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

async function fileExists(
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

const firstAutomatic =
  PLAN.automatic[0];

if (
  !firstAutomatic
) {
  throw new Error(
    'Role Phase Plan sin operación automática.',
  );
}

const FIRST_OPERATION_ID =
  firstAutomatic.operationId;

const NOW =
  new Date(
    '2026-11-30T23:00:00.000Z',
  );

const NOW_MS =
  NOW.getTime();

function requestFor():
  RolePhaseRealTransportRequest {
  return createRolePhaseRealTransportRequest(
    PLAN,
    FIRST_OPERATION_ID,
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

  const authorizationResult =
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
    authorizationResult.status !==
      'claimed' ||
    !authorizationResult.claim
  ) {
    throw new Error(
      'Fixture no pudo adquirir authorization claim.',
    );
  }

  const authorizationClaim =
    authorizationResult.claim;

  const packageBuild =
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        authorizationClaimsDirectory,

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

  if (
    packageBuild.status !==
      'ready_build_disabled' ||
    !packageBuild.package ||
    !packageBuild.persistedClaim
  ) {
    throw new Error(
      'Fixture no pudo construir Live Authorization Package.',
    );
  }

  const authorizationPackage =
    packageBuild.package;

  return {
    authorizationClaimsDirectory,

    session,

    request,

    authorizationClaim,

    authorizationPackage,
  };
}

const directory =
  await mkdtemp(
    path.join(
      tmpdir(),
      'the-clock-role-phase-real-run-attempt-',
    ),
  );

const attemptsDirectory =
  path.join(
    directory,
    'real-run-attempts',
  );

try {
  /*
   * ======================================================
   * TEST 1 — CLAIM VÁLIDO Y DURABLE
   * ======================================================
   */
  const validFixture =
    await authorizationFixture(
      directory,
      '500000000000000000000001',
    );

  const first =
    await claimRolePhaseDurableRealRunAttempt({
      attemptsDirectory,

      session:
        validFixture.session,

      plan:
        PLAN,

      request:
        validFixture.request,

      authorizationClaim:
        validFixture.authorizationClaim,

      authorizationPackage:
        validFixture.authorizationPackage,

      now:
        new Date(
          NOW_MS +
          2000,
        ),
    });

  if (
    first.status !==
      'claimed' ||
    !first.claim ||
    !first.markerPath
  ) {
    throw new Error(
      'Primer Real-Run Attempt Claim no fue adquirido.',
    );
  }

  const persistedClaim =
    JSON.parse(
      await readFile(
        first.markerPath,
        'utf8',
      ),
    ) as RolePhaseDurableRealRunAttemptClaim;

  const markerStat =
    await stat(
      first.markerPath,
    );

  const validDurableClaim =
    first.claimAcquiredThisRun &&
    first.sessionOpportunityConsumed &&
    first.transportCalls ===
      0 &&
    first.mutationCalls ===
      0 &&
    first.executionAllowed ===
      false &&
    first.realTransportAllowed ===
      false &&
    (
      markerStat.mode &
      0o777
    ) ===
      0o600 &&
    verifyRolePhaseDurableRealRunAttemptClaim(
      persistedClaim,
      {
        session:
          validFixture.session,

        plan:
          PLAN,

        request:
          validFixture.request,

        authorizationClaim:
          validFixture.authorizationClaim,

        authorizationPackage:
          validFixture.authorizationPackage,
      },
    );

  /*
   * ======================================================
   * TEST 2 — REPLAY TRAS RESTART
   * ======================================================
   */
  const replay =
    await claimRolePhaseDurableRealRunAttempt({
      attemptsDirectory,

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

      authorizationClaim:
        structuredClone(
          validFixture.authorizationClaim,
        ),

      authorizationPackage:
        structuredClone(
          validFixture.authorizationPackage,
        ),

      now:
        new Date(
          NOW_MS +
          3000,
        ),
    });

  const replayBlocked =
    replay.status ===
      'blocked' &&
    replay.blockReason ===
      'already_claimed' &&
    !replay.claimAcquiredThisRun &&
    replay.sessionOpportunityConsumed &&
    replay.transportCalls ===
      0 &&
    replay.mutationCalls ===
      0;

  /*
   * ======================================================
   * TEST 3 — PACKAGE TAMPER BLOQUEA ANTES DE FILESYSTEM
   * ======================================================
   */
  const tamperFixture =
    await authorizationFixture(
      directory,
      '500000000000000000000002',
    );

  const tamperedPackage =
    structuredClone(
      tamperFixture.authorizationPackage,
    );

  tamperedPackage.operationId =
    'create_role:tampered';

  const tamperResult =
    await claimRolePhaseDurableRealRunAttempt({
      attemptsDirectory,

      session:
        tamperFixture.session,

      plan:
        PLAN,

      request:
        tamperFixture.request,

      authorizationClaim:
        tamperFixture.authorizationClaim,

      authorizationPackage:
        tamperedPackage,

      now:
        new Date(
          NOW_MS +
          2000,
        ),
    });

  const tamperMarkerPath =
    path.join(
      attemptsDirectory,
      `${tamperFixture.session.sessionId}.json`,
    );

  const packageTamperBlockedBeforeFilesystem =
    tamperResult.status ===
      'blocked' &&
    tamperResult.blockReason ===
      'package_validation_failed' &&
    tamperResult.markerPath ===
      null &&
    !tamperResult.claimAcquiredThisRun &&
    !tamperResult.sessionOpportunityConsumed &&
    !await fileExists(
      tamperMarkerPath,
    );

  /*
   * ======================================================
   * TEST 4 — SESSION STALE BLOQUEA ANTES DE FILESYSTEM
   * ======================================================
   */
  const staleFixture =
    await authorizationFixture(
      directory,
      '500000000000000000000003',
    );

  staleFixture.session
    .source
    .snapshotCapturedAt =
    new Date(
      NOW_MS -
      30 * 60 * 1000 -
      1,
    ).toISOString();

  const staleResult =
    await claimRolePhaseDurableRealRunAttempt({
      attemptsDirectory,

      session:
        staleFixture.session,

      plan:
        PLAN,

      request:
        staleFixture.request,

      authorizationClaim:
        staleFixture.authorizationClaim,

      authorizationPackage:
        staleFixture.authorizationPackage,

      now:
        new Date(
          NOW_MS +
          2000,
        ),
    });

  const staleMarkerPath =
    path.join(
      attemptsDirectory,
      `${staleFixture.session.sessionId}.json`,
    );

  const staleBlockedBeforeFilesystem =
    staleResult.status ===
      'blocked' &&
    staleResult.blockReason ===
      'authorization_validation_failed' &&
    staleResult.markerPath ===
      null &&
    !staleResult.sessionOpportunityConsumed &&
    !await fileExists(
      staleMarkerPath,
    );

  /*
   * ======================================================
   * TEST 5 — RECEIPT EXPIRADO BLOQUEA ANTES DE FILESYSTEM
   * ======================================================
   */
  const expiredFixture =
    await authorizationFixture(
      directory,
      '500000000000000000000004',
    );

  const expiredResult =
    await claimRolePhaseDurableRealRunAttempt({
      attemptsDirectory,

      session:
        expiredFixture.session,

      plan:
        PLAN,

      request:
        expiredFixture.request,

      authorizationClaim:
        expiredFixture.authorizationClaim,

      authorizationPackage:
        expiredFixture.authorizationPackage,

      now:
        new Date(
          NOW_MS +
          11 * 60 * 1000,
        ),
    });

  const expiredMarkerPath =
    path.join(
      attemptsDirectory,
      `${expiredFixture.session.sessionId}.json`,
    );

  const expiredBlockedBeforeFilesystem =
    expiredResult.status ===
      'blocked' &&
    expiredResult.markerPath ===
      null &&
    !expiredResult.sessionOpportunityConsumed &&
    !await fileExists(
      expiredMarkerPath,
    );

  /*
   * ======================================================
   * TEST 6 — PREEXISTING MARKER NUNCA SE SOBREESCRIBE
   * ======================================================
   */
  const existingFixture =
    await authorizationFixture(
      directory,
      '500000000000000000000005',
    );

  await mkdir(
    attemptsDirectory,
    {
      recursive:
        true,
    },
  );

  const existingMarkerPath =
    path.join(
      attemptsDirectory,
      `${existingFixture.session.sessionId}.json`,
    );

  const sentinel =
    'PREEXISTING_REAL_RUN_ATTEMPT_MARKER\n';

  await writeFile(
    existingMarkerPath,
    sentinel,
    {
      encoding:
        'utf8',

      flag:
        'wx',

      mode:
        0o600,
    },
  );

  const existingResult =
    await claimRolePhaseDurableRealRunAttempt({
      attemptsDirectory,

      session:
        existingFixture.session,

      plan:
        PLAN,

      request:
        existingFixture.request,

      authorizationClaim:
        existingFixture.authorizationClaim,

      authorizationPackage:
        existingFixture.authorizationPackage,

      now:
        new Date(
          NOW_MS +
          2000,
        ),
    });

  const afterExisting =
    await readFile(
      existingMarkerPath,
      'utf8',
    );

  const preexistingNeverOverwritten =
    existingResult.status ===
      'blocked' &&
    existingResult.blockReason ===
      'already_claimed' &&
    !existingResult.claimAcquiredThisRun &&
    existingResult.sessionOpportunityConsumed &&
    afterExisting ===
      sentinel;

  /*
   * ======================================================
   * TEST 7 — TAMPER DEL ATTEMPT CLAIM
   * ======================================================
   */
  const tamperedAttemptClaim =
    structuredClone(
      persistedClaim,
    );

  tamperedAttemptClaim.operationId =
    'create_role:tampered';

  const attemptClaimTamperDetected =
    !verifyRolePhaseDurableRealRunAttemptClaim(
      tamperedAttemptClaim,
      {
        session:
          validFixture.session,

        plan:
          PLAN,

        request:
          validFixture.request,

        authorizationClaim:
          validFixture.authorizationClaim,

        authorizationPackage:
          validFixture.authorizationPackage,
      },
    );

  /*
   * ======================================================
   * TEST 8 — PACKAGE FINGERPRINT SELLADO
   * ======================================================
   */
  const exactPackageBinding =
    persistedClaim
      .liveAuthorizationPackageFingerprint ===
      validFixture.authorizationPackage
        .packageFingerprint &&
    persistedClaim
      .durableAuthorizationClaimFingerprint ===
      validFixture.authorizationClaim
        .claimFingerprint &&
    persistedClaim
      .requestFingerprint ===
      validFixture.request
        .requestFingerprint &&
    persistedClaim
      .operationId ===
      validFixture.request
        .operationId &&
    persistedClaim.controls
      .singleOperation &&
    !persistedClaim.controls
      .retryAllowed &&
    !persistedClaim.controls
      .rollbackAllowed &&
    !persistedClaim.controls
      .continuationAllowed;

  const success =
    validDurableClaim &&
    replayBlocked &&
    packageTamperBlockedBeforeFilesystem &&
    staleBlockedBeforeFilesystem &&
    expiredBlockedBeforeFilesystem &&
    preexistingNeverOverwritten &&
    attemptClaimTamperDetected &&
    exactPackageBinding;

  console.log('');
  console.log(
    'Role Phase Durable Real-Run Attempt Claim v1',
  );
  console.log('');

  console.log(
    `Primer attempt claim persistido + fingerprint válido: ${validDurableClaim ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Marker mode 0600: ${(markerStat.mode & 0o777) === 0o600 ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Live Authorization Package fingerprint sellado: ${exactPackageBinding ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Replay tras restart bloqueado: ${replayBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Package tamper bloqueado antes de filesystem: ${packageTamperBlockedBeforeFilesystem ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Session stale bloqueada antes de filesystem: ${staleBlockedBeforeFilesystem ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Receipt expirado bloqueado antes de filesystem: ${expiredBlockedBeforeFilesystem ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Marker preexistente nunca sobrescrito: ${preexistingNeverOverwritten ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Tamper del attempt claim detectado: ${attemptClaimTamperDetected ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Prueba completa: ${success ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    'NETWORK: NO',
  );

  console.log(
    'TRANSPORT CALLS: 0',
  );

  console.log(
    'MUTATION CALLS: 0',
  );

  console.log(
    'RETRY: NO',
  );

  console.log(
    'UNCLAIM: NO',
  );

  console.log(
    'AUTOMATIC ROLLBACK: NO',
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
