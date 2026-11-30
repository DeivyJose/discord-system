import {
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
  readFile as readProjectFile,
} from 'node:fs/promises';

import {
  createRolePhaseRealTransportRequest,
  createRolePhaseRealTransportRequestFingerprint,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import {
  claimRolePhaseDurableSingleOperationAuthorization,
  verifyRolePhaseDurableSingleOperationAuthorization,
  verifyRolePhaseDurableSingleOperationClaim,
} from './rolePhaseDurableSingleOperationAuthorization.js';

import type {
  RolePhaseDurableSingleOperationClaim,
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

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
    await readProjectFile(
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

const firstAutomatic =
  PLAN.automatic[0];

const secondAutomatic =
  PLAN.automatic[1];

if (
  !firstAutomatic ||
  !secondAutomatic
) {
  throw new Error(
    'Role Phase Plan requiere al menos dos operaciones automáticas.',
  );
}

const FIRST_OPERATION_ID =
  firstAutomatic.operationId;

const SECOND_OPERATION_ID =
  secondAutomatic.operationId;

const NOW =
  new Date(
    '2026-11-30T20:30:00.000Z',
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

function refingerprint(
  request:
    RolePhaseRealTransportRequest,
): void {
  request.requestFingerprint =
    createRolePhaseRealTransportRequestFingerprint({
      schemaVersion:
        request.schemaVersion,

      fingerprintVersion:
        request.fingerprintVersion,

      generatedAt:
        request.generatedAt,

      guildId:
        request.guildId,

      rolePhasePlanFingerprint:
        request.rolePhasePlanFingerprint,

      operationId:
        request.operationId,

      blueprintId:
        request.blueprintId,

      payload:
        request.payload,

      executionAllowed:
        request.executionAllowed,
    });
}

function sessionFor(
  sessionId =
    '0123456789abcdef01234567',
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

const request =
  requestFor(
    FIRST_OPERATION_ID,
  );

const session =
  sessionFor();

const directory =
  await mkdtemp(
    path.join(
      tmpdir(),
      'the-clock-role-phase-durable-auth-',
    ),
  );

try {
  /*
   * ======================================================
   * TEST 1 — VERIFICACIÓN VÁLIDA
   * ======================================================
   */
  const validVerification =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session,

      plan:
        PLAN,

      request,

      now:
        NOW,
    });

  const verificationPass =
    validVerification.status ===
      'valid' &&
    validVerification.summary
      .valid &&
    validVerification
      .requestVerification
      .status ===
      'valid' &&
    validVerification.executionAllowed ===
      false &&
    validVerification.realTransportAllowed ===
      false;

  /*
   * ======================================================
   * TEST 2 — PRIMER CLAIM DURABLE
   * ======================================================
   */
  const firstClaim =
    await claimRolePhaseDurableSingleOperationAuthorization({
      directory,

      session,

      plan:
        PLAN,

      request,

      now:
        NOW,
    });

  const markerPath =
    firstClaim.markerPath;

  if (
    !markerPath ||
    !firstClaim.claim
  ) {
    throw new Error(
      'Primer claim durable no fue creado.',
    );
  }

  const persisted =
    JSON.parse(
      await readFile(
        markerPath,
        'utf8',
      ),
    ) as RolePhaseDurableSingleOperationClaim;

  const markerStat =
    await stat(
      markerPath,
    );

  const firstClaimPass =
    firstClaim.status ===
      'claimed' &&
    firstClaim.claimed &&
    firstClaim.transportCalls ===
      0 &&
    firstClaim.mutationCalls ===
      0 &&
    firstClaim.executionAllowed ===
      false &&
    firstClaim.realTransportAllowed ===
      false &&
    verifyRolePhaseDurableSingleOperationClaim(
      persisted,
      {
        session,

        plan:
          PLAN,

        request,
      },
    ) &&
    (
      markerStat.mode &
      0o777
    ) ===
      0o600;

  /*
   * ======================================================
   * TEST 3 — RESTART / REPLAY
   *
   * Nueva invocación sin estado en memoria.
   * El archivo durable debe bloquear.
   * ======================================================
   */
  const replayAfterRestart =
    await claimRolePhaseDurableSingleOperationAuthorization({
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
          request,
        ),

      now:
        new Date(
          NOW_MS +
          1000,
        ),
    });

  const durableReplayBlocked =
    replayAfterRestart.status ===
      'blocked' &&
    replayAfterRestart.blockReason ===
      'already_claimed' &&
    !replayAfterRestart.claimed &&
    replayAfterRestart.transportCalls ===
      0 &&
    replayAfterRestart.mutationCalls ===
      0;

  /*
   * ======================================================
   * TEST 4 — MISMA SESSION, OTRA OPERACIÓN
   * ======================================================
   */
  const secondRequest =
    requestFor(
      SECOND_OPERATION_ID,
    );

  const secondOperationAttempt =
    await claimRolePhaseDurableSingleOperationAuthorization({
      directory,

      session:
        structuredClone(
          session,
        ),

      plan:
        PLAN,

      request:
        secondRequest,

      now:
        new Date(
          NOW_MS +
          2000,
        ),
    });

  const sameSessionOtherOperationBlocked =
    secondOperationAttempt.status ===
      'blocked' &&
    secondOperationAttempt.blockReason ===
      'already_claimed';

  /*
   * ======================================================
   * TEST 5 — REQUEST ALTERADO + RE-FINGERPRINT
   * ======================================================
   */
  const tamperedRequest =
    structuredClone(
      request,
    );

  (
    tamperedRequest
      .payload as {
        permissions:
          string;
      }
  ).permissions =
    '8';

  refingerprint(
    tamperedRequest,
  );

  const tamperedRequestVerification =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        sessionFor(
          '111111111111111111111111',
        ),

      plan:
        PLAN,

      request:
        tamperedRequest,

      now:
        NOW,
    });

  const tamperedRequestBlocked =
    tamperedRequestVerification.status ===
      'blocked';

  /*
   * ======================================================
   * TEST 6 — PROVENANCE MISMATCH
   * ======================================================
   */
  const badProvenanceSession =
    sessionFor(
      '222222222222222222222222',
    );

  badProvenanceSession
    .provenanceFingerprint =
    'd'.repeat(
      64,
    );

  badProvenanceSession
    .provenanceBinding
    .expectedProvenanceFingerprint =
    badProvenanceSession
      .provenanceFingerprint;

  badProvenanceSession
    .provenanceBinding
    .recalculatedProvenanceFingerprint =
    badProvenanceSession
      .provenanceFingerprint;

  badProvenanceSession
    .provenanceBinding
    .gateProvenanceFingerprint =
    badProvenanceSession
      .provenanceFingerprint;

  badProvenanceSession
    .provenanceBinding
    .receiptProvenanceFingerprint =
    badProvenanceSession
      .provenanceFingerprint;

  if (
    badProvenanceSession
      .receiptClaim
  ) {
    badProvenanceSession
      .receiptClaim
      .provenanceFingerprint =
      badProvenanceSession
        .provenanceFingerprint;
  }

  const provenanceBlocked =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        badProvenanceSession,

      plan:
        PLAN,

      request,

      now:
        NOW,
    }).status ===
      'blocked';

  /*
   * ======================================================
   * TEST 7 — CONTENT BINDING TAMPER
   * ======================================================
   */
  const badContent =
    sessionFor(
      '333333333333333333333333',
    );

  badContent
    .contentBinding
    .matchesGate =
    false;

  const contentBindingBlocked =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        badContent,

      plan:
        PLAN,

      request,

      now:
        NOW,
    }).status ===
      'blocked';

  /*
   * ======================================================
   * TEST 8 — ENVELOPE TAMPER
   * ======================================================
   */
  const badEnvelope =
    sessionFor(
      '444444444444444444444444',
    );

  badEnvelope
    .envelopeBinding
    .recalculatedGateEnvelopeFingerprint =
    'e'.repeat(
      64,
    );

  const envelopeBlocked =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        badEnvelope,

      plan:
        PLAN,

      request,

      now:
        NOW,
    }).status ===
      'blocked';

  /*
   * ======================================================
   * TEST 9 — RECEIPT CLAIM MISMATCH
   * ======================================================
   */
  const badReceiptClaim =
    sessionFor(
      '555555555555555555555555',
    );

  if (
    !badReceiptClaim
      .receiptClaim
  ) {
    throw new Error(
      'Fixture sin receipt claim.',
    );
  }

  badReceiptClaim
    .receiptClaim
    .receiptId =
    'f'.repeat(
      24,
    );

  const receiptClaimBlocked =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        badReceiptClaim,

      plan:
        PLAN,

      request,

      now:
        NOW,
    }).status ===
      'blocked';

  /*
   * ======================================================
   * TEST 10 — RECEIPT EXPIRADO
   * ======================================================
   */
  const expiredReceipt =
    sessionFor(
      '666666666666666666666666',
    );

  expiredReceipt
    .source
    .receiptExpiresAt =
    new Date(
      NOW_MS -
      1,
    ).toISOString();

  const expiredReceiptBlocked =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        expiredReceipt,

      plan:
        PLAN,

      request,

      now:
        NOW,
    }).status ===
      'blocked';

  /*
   * ======================================================
   * TEST 11 — SNAPSHOT >30m
   * ======================================================
   */
  const staleSnapshot =
    sessionFor(
      '777777777777777777777777',
    );

  staleSnapshot
    .source
    .snapshotCapturedAt =
    new Date(
      NOW_MS -
      30 * 60 * 1000 -
      1,
    ).toISOString();

  const staleSnapshotBlocked =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        staleSnapshot,

      plan:
        PLAN,

      request,

      now:
        NOW,
    }).status ===
      'blocked';

  /*
   * ======================================================
   * TEST 12 — SNAPSHOT FUTURO
   * ======================================================
   */
  const futureSnapshot =
    sessionFor(
      '888888888888888888888888',
    );

  futureSnapshot
    .source
    .snapshotCapturedAt =
    new Date(
      NOW_MS +
      1,
    ).toISOString();

  const futureSnapshotBlocked =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        futureSnapshot,

      plan:
        PLAN,

      request,

      now:
        NOW,
    }).status ===
      'blocked';

  /*
   * ======================================================
   * TEST 13 — SESSION CON BLOCK CHECK
   * ======================================================
   */
  const blockedSession =
    sessionFor(
      '999999999999999999999999',
    );

  blockedSession.checks = [
    {
      status:
        'block',
    },
  ];

  const sessionBlockCheckBlocked =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        blockedSession,

      plan:
        PLAN,

      request,

      now:
        NOW,
    }).status ===
      'blocked';

  /*
   * ======================================================
   * TEST 14 — SESSION EXECUTION BOUNDARY TAMPER
   * ======================================================
   */
  const unsafeSession =
    sessionFor(
      'aaaaaaaaaaaaaaaaaaaaaaaa',
    );

  unsafeSession
    .executionAllowed =
    true;

  const executionBoundaryBlocked =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        unsafeSession,

      plan:
        PLAN,

      request,

      now:
        NOW,
    }).status ===
      'blocked';

  /*
   * ======================================================
   * TEST 15 — SESSION ID PATH UNSAFE
   * ======================================================
   */
  const unsafeIdSession =
    sessionFor(
      '../../unsafe-session-id',
    );

  const unsafeIdResult =
    await claimRolePhaseDurableSingleOperationAuthorization({
      directory:
        path.join(
          directory,
          'unsafe-id',
        ),

      session:
        unsafeIdSession,

      plan:
        PLAN,

      request,

      now:
        NOW,
    });

  const unsafeSessionIdBlocked =
    unsafeIdResult.status ===
      'blocked' &&
    unsafeIdResult.blockReason ===
      'validation_failed' &&
    unsafeIdResult.markerPath ===
      null;

  /*
   * ======================================================
   * TEST 16 — PREEXISTING MARKER NO SE SOBREESCRIBE
   * ======================================================
   */
  const hostileDirectory =
    path.join(
      directory,
      'preexisting',
    );

  await mkdir(
    hostileDirectory,
    {
      recursive:
        true,
    },
  );

  const preexistingSession =
    sessionFor(
      'bbbbbbbbbbbbbbbbbbbbbbbb',
    );

  const hostileMarker =
    path.join(
      hostileDirectory,
      `${preexistingSession.sessionId}.json`,
    );

  const hostileContents =
    'DO NOT OVERWRITE\n';

  await writeFile(
    hostileMarker,
    hostileContents,
    'utf8',
  );

  const preexistingResult =
    await claimRolePhaseDurableSingleOperationAuthorization({
      directory:
        hostileDirectory,

      session:
        preexistingSession,

      plan:
        PLAN,

      request,

      now:
        NOW,
    });

  const contentsAfterAttempt =
    await readFile(
      hostileMarker,
      'utf8',
    );

  const preexistingMarkerBlocked =
    preexistingResult.status ===
      'blocked' &&
    preexistingResult.blockReason ===
      'already_claimed' &&
    contentsAfterAttempt ===
      hostileContents;

  /*
   * ======================================================
   * TEST 17 — CLAIM FINGERPRINT TAMPER
   * ======================================================
   */
  const tamperedClaim =
    structuredClone(
      persisted,
    );

  tamperedClaim
    .requestFingerprint =
    '0'.repeat(
      64,
    );

  const claimTamperDetected =
    !verifyRolePhaseDurableSingleOperationClaim(
      tamperedClaim,
      {
        session,

        plan:
          PLAN,

        request,
      },
    );

  /*
   * ======================================================
   * FINAL
   * ======================================================
   */
  const success =
    verificationPass &&
    firstClaimPass &&
    durableReplayBlocked &&
    sameSessionOtherOperationBlocked &&
    tamperedRequestBlocked &&
    provenanceBlocked &&
    contentBindingBlocked &&
    envelopeBlocked &&
    receiptClaimBlocked &&
    expiredReceiptBlocked &&
    staleSnapshotBlocked &&
    futureSnapshotBlocked &&
    sessionBlockCheckBlocked &&
    executionBoundaryBlocked &&
    unsafeSessionIdBlocked &&
    preexistingMarkerBlocked &&
    claimTamperDetected;

  console.log('');
  console.log(
    'Role Phase Durable Single-Operation Authorization v1 — LOCAL ONLY',
  );
  console.log('');

  console.log(
    `ExecutionSession v6 + bindings válidos: ${verificationPass ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Primer claim durable persistido + fingerprint válido: ${firstClaimPass ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Replay tras reinicio bloqueado por filesystem: ${durableReplayBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Misma Session no puede cambiar a otra operación: ${sameSessionOtherOperationBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Request alterado bloqueado: ${tamperedRequestBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Provenance mismatch bloqueado: ${provenanceBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Content Binding alterado bloqueado: ${contentBindingBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Envelope Binding alterado bloqueado: ${envelopeBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Receipt Claim mismatch bloqueado: ${receiptClaimBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Receipt expirado bloqueado: ${expiredReceiptBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Snapshot >30m bloqueado: ${staleSnapshotBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Snapshot futuro bloqueado: ${futureSnapshotBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Session con block check bloqueada: ${sessionBlockCheckBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `executionAllowed alterado bloqueado: ${executionBoundaryBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Session ID inseguro bloqueado antes de filesystem: ${unsafeSessionIdBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Marker preexistente nunca se sobrescribe: ${preexistingMarkerBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Tamper del claim fingerprint detectado: ${claimTamperDetected ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Prueba completa: ${success ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    'DISCORD.JS: NO',
  );

  console.log(
    'GUILD: NO',
  );

  console.log(
    'CLIENT: NO',
  );

  console.log(
    'CLIENT.LOGIN: NO',
  );

  console.log(
    'TOKEN: NO',
  );

  console.log(
    'TRANSPORT: NO',
  );

  console.log(
    'TRANSPORT CALLS: 0',
  );

  console.log(
    'MUTATION CALLS: 0',
  );

  console.log(
    'DELETE / UNCLAIM API: NO',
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
