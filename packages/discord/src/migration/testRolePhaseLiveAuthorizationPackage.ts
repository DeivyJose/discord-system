import {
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

import {
  createRolePhaseLiveAuthorizationPackage,
  ROLE_PHASE_LIVE_AUTHORIZATION_PACKAGE_BUILD_ENABLED,
  verifyRolePhaseLiveAuthorizationPackage,
} from './rolePhaseLiveAuthorizationPackage.js';

import {
  createRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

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
    '2026-11-30T21:30:00.000Z',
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

async function createClaim(
  directory:
    string,

  session:
    RolePhaseExecutionSessionView,
) {
  const request =
    requestFor();

  const claim =
    await claimRolePhaseDurableSingleOperationAuthorization({
      directory,

      session,

      plan:
        PLAN,

      request,

      now:
        NOW,
    });

  if (
    claim.status !==
      'claimed' ||
    !claim.claim ||
    !claim.markerPath
  ) {
    throw new Error(
      'Fixture no pudo crear claim durable.',
    );
  }

  const persistedClaim =
    claim.claim;

  return {
    request,

    claim,

    persistedClaim,
  };
}

const directory =
  await mkdtemp(
    path.join(
      tmpdir(),
      'the-clock-role-phase-live-auth-package-',
    ),
  );

try {
  /*
   * ======================================================
   * TEST 1 — PACKAGE VÁLIDO DESDE CLAIM PERSISTIDO
   * ======================================================
   */
  const session =
    sessionFor(
      '100000000000000000000001',
    );

  const fixture =
    await createClaim(
      directory,
      session,
    );

  const result =
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        directory,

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

  const value =
    result.package;

  if (
    !value ||
    !result.persistedClaim
  ) {
    throw new Error(
      'Package válido no fue creado.',
    );
  }

  const verification =
    verifyRolePhaseLiveAuthorizationPackage({
      package:
        value,

      session,

      plan:
        PLAN,

      request:
        fixture.request,

      claim:
        result.persistedClaim,

      now:
        new Date(
          NOW_MS +
          1000,
        ),
    });

  const validPackage =
    result.status ===
      'ready_build_disabled' &&
    result.filesystemClaimVerified &&
    result.buildEnabled ===
      false &&
    result.connectionAttempted ===
      false &&
    result.transportCalls ===
      0 &&
    result.mutationCalls ===
      0 &&
    result.executionAllowed ===
      false &&
    result.realTransportAllowed ===
      false &&
    value.controls
      .singleOperation ===
      true &&
    value.controls
      .continuationAllowed ===
      false &&
    value.controls
      .buildEnabled ===
      false &&
    verification.status ===
      'valid';

  /*
   * ======================================================
   * TEST 2 — PACKAGE CREATION ES IDEMPOTENTE
   *
   * No consume un segundo claim.
   * Solo vuelve a leer/verificar el marker existente.
   * ======================================================
   */
  const secondPackage =
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        directory,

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

  const packageIdempotent =
    secondPackage.status ===
      'ready_build_disabled' &&
    secondPackage
      .filesystemClaimVerified &&
    secondPackage.package !==
      null &&
    secondPackage
      .persistedClaim
      ?.claimFingerprint ===
      fixture.persistedClaim
        .claimFingerprint;

  /*
   * ======================================================
   * TEST 3 — SIN MARKER DURABLE
   * ======================================================
   */
  const missingSession =
    sessionFor(
      '100000000000000000000002',
    );

  const missingRequest =
    requestFor();

  const missingResult =
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        directory,

      session:
        missingSession,

      plan:
        PLAN,

      request:
        missingRequest,

      now:
        NOW,
    });

  const missingMarkerBlocked =
    missingResult.status ===
      'blocked' &&
    missingResult.blockReason ===
      'claim_marker_missing' &&
    !missingResult
      .filesystemClaimVerified;

  /*
   * ======================================================
   * TEST 4 — JSON CORRUPTO
   * ======================================================
   */
  const corruptSession =
    sessionFor(
      '100000000000000000000003',
    );

  const corruptMarker =
    path.join(
      directory,
      `${corruptSession.sessionId}.json`,
    );

  await writeFile(
    corruptMarker,
    '{ broken json',
    'utf8',
  );

  const corruptResult =
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        directory,

      session:
        corruptSession,

      plan:
        PLAN,

      request:
        requestFor(),

      now:
        NOW,
    });

  const corruptMarkerBlocked =
    corruptResult.status ===
      'blocked' &&
    corruptResult.blockReason ===
      'claim_marker_invalid';

  /*
   * ======================================================
   * TEST 5 — CLAIM VÁLIDO DE OTRA SESSION
   * ======================================================
   */
  const sourceSession =
    sessionFor(
      '100000000000000000000004',
    );

  const sourceFixture =
    await createClaim(
      directory,
      sourceSession,
    );

  const mismatchSession =
    sessionFor(
      '100000000000000000000005',
    );

  const mismatchPath =
    path.join(
      directory,
      `${mismatchSession.sessionId}.json`,
    );

  await writeFile(
    mismatchPath,
    JSON.stringify(
      sourceFixture.persistedClaim,
      null,
      2,
    ) + '\n',
    'utf8',
  );

  const mismatchResult =
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        directory,

      session:
        mismatchSession,

      plan:
        PLAN,

      request:
        requestFor(),

      now:
        new Date(
          NOW_MS +
          1000,
        ),
    });

  const mismatchBlocked =
    mismatchResult.status ===
      'blocked' &&
    mismatchResult.blockReason ===
      'claim_marker_mismatch';

  /*
   * ======================================================
   * TEST 6 — SESSION STALE AUNQUE CLAIM EXISTA
   * ======================================================
   */
  const staleSession =
    sessionFor(
      '100000000000000000000006',
    );

  const staleFixture =
    await createClaim(
      directory,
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
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        directory,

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
      'blocked' &&
    staleResult.blockReason ===
      'authorization_invalid';

  /*
   * ======================================================
   * TEST 7 — RECEIPT VENCE DESPUÉS DEL CLAIM
   * ======================================================
   */
  const expiringSession =
    sessionFor(
      '100000000000000000000007',
    );

  const expiringFixture =
    await createClaim(
      directory,
      expiringSession,
    );

  const expiredResult =
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        directory,

      session:
        expiringSession,

      plan:
        PLAN,

      request:
        expiringFixture.request,

      now:
        new Date(
          NOW_MS +
          11 * 60 * 1000,
        ),
    });

  const expiredBlocked =
    expiredResult.status ===
      'blocked' &&
    expiredResult.blockReason ===
      'authorization_invalid';

  /*
   * ======================================================
   * TEST 8 — PACKAGE FINGERPRINT TAMPER
   * ======================================================
   */
  const tamperedPackage =
    structuredClone(
      value,
    );

  tamperedPackage.operationId =
    'create_role:tampered';

  const tamperVerification =
    verifyRolePhaseLiveAuthorizationPackage({
      package:
        tamperedPackage,

      session,

      plan:
        PLAN,

      request:
        fixture.request,

      claim:
        result.persistedClaim,

      now:
        new Date(
          NOW_MS +
          1000,
        ),
    });

  const packageTamperBlocked =
    tamperVerification.status ===
      'blocked';

  /*
   * ======================================================
   * TEST 9 — BUILD FLAG SIEMPRE APAGADO
   * ======================================================
   */
  const buildFlagDisabled =
    ROLE_PHASE_LIVE_AUTHORIZATION_PACKAGE_BUILD_ENABLED ===
      false;

  /*
   * ======================================================
   * FINAL
   * ======================================================
   */
  const success =
    validPackage &&
    packageIdempotent &&
    missingMarkerBlocked &&
    corruptMarkerBlocked &&
    mismatchBlocked &&
    staleBlocked &&
    expiredBlocked &&
    packageTamperBlocked &&
    buildFlagDisabled;

  console.log('');
  console.log(
    'Role Phase Live Authorization Package v1 — BUILD DISABLED',
  );
  console.log('');

  console.log(
    `Session + Plan + Request + claim persistido → Package válido: ${validPackage ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Creación/verificación del Package es idempotente: ${packageIdempotent ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Marker durable ausente bloqueado: ${missingMarkerBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Marker JSON corrupto bloqueado: ${corruptMarkerBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Claim perteneciente a otra Session bloqueado: ${mismatchBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Session stale bloqueada aunque exista claim: ${staleBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Receipt vencido después del claim bloqueado: ${expiredBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Tamper del Package fingerprint detectado: ${packageTamperBlocked ? 'SÍ' : 'NO'}`,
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
    'CONNECTION ATTEMPTED: NO',
  );

  console.log(
    'TRANSPORT CALLS: 0',
  );

  console.log(
    'MUTATION CALLS: 0',
  );

  console.log(
    'ENTRYPOINT LIVE: NO',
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
