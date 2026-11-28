import {
  readFile,
} from 'node:fs/promises';

import path from 'node:path';

import {
  BuildDisabledRolePhaseRealTransport,
  createRolePhaseRealTransportRequest,
  createRolePhaseRealTransportRequestFingerprint,
  ROLE_PHASE_REAL_TRANSPORT_BUILD_ENABLED,
  RolePhaseRealTransportBoundaryError,
  verifyRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import {
  createRolePhasePlanFingerprint,
} from './rolePhasePlan.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

async function readJson<T>(
  ...segments:
    string[]
): Promise<T> {
  const projectRoot =
    path.resolve(
      process.cwd(),
      '../..',
    );

  return JSON.parse(
    await readFile(
      path.join(
        projectRoot,
        ...segments,
      ),
      'utf8',
    ),
  ) as T;
}

function refingerprintRequest(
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

const plan =
  await readJson<
    RolePhasePlan
  >(
    '.data',
    'role-phase-plan',
    'latest.json',
  );

const firstAutomatic =
  plan.automatic[0];

if (
  !firstAutomatic
) {
  throw new Error(
    'Role Phase Plan sin automatic payload.',
  );
}

const fixedNow =
  new Date(
    '2026-11-28T20:00:00.000Z',
  );

/*
 * ======================================================
 * TEST 1 — LOS 22 REQUESTS SON CONSTRUIBLES Y VÁLIDOS
 * ======================================================
 */

const allRequests =
  plan.automatic.map(
    automatic =>
      createRolePhaseRealTransportRequest(
        plan,
        automatic.operationId,
        fixedNow,
      ),
  );

const all22Valid =
  allRequests.length ===
    22 &&
  allRequests.every(
    request => {
      const verification =
        verifyRolePhaseRealTransportRequest(
          plan,
          request,
          fixedNow,
        );

      return (
        verification.status ===
          'valid' &&
        verification.summary
          .valid &&
        request.payload
          .permissions ===
            '0' &&
        request.executionAllowed ===
          false
      );
    },
  );

/*
 * ======================================================
 * TEST 2 — REQUEST FINGERPRINT ES SEMÁNTICO
 * ======================================================
 */

const timeA =
  createRolePhaseRealTransportRequest(
    plan,
    firstAutomatic.operationId,
    new Date(
      '2026-11-28T20:00:00.000Z',
    ),
  );

const timeB =
  createRolePhaseRealTransportRequest(
    plan,
    firstAutomatic.operationId,
    new Date(
      '2026-11-28T21:00:00.000Z',
    ),
  );

const semanticFingerprintStable =
  timeA.generatedAt !==
    timeB.generatedAt &&
  timeA.requestFingerprint ===
    timeB.requestFingerprint;

/*
 * ======================================================
 * TEST 3 — BUILD DISABLED BLOQUEA REQUEST VÁLIDO
 * ======================================================
 */

const transport =
  new BuildDisabledRolePhaseRealTransport();

const validRequest =
  createRolePhaseRealTransportRequest(
    plan,
    firstAutomatic.operationId,
    fixedNow,
  );

const disabledResult =
  transport.execute(
    plan,
    validRequest,
    fixedNow,
  );

const validStillBlocked =
  disabledResult.status ===
    'blocked' &&
  disabledResult.blockReason ===
    'build_disabled' &&
  disabledResult.buildEnabled ===
    false &&
  disabledResult
    .transportConsumed &&
  disabledResult.attempts ===
    1 &&
  disabledResult.mutationCalls ===
    0 &&
  disabledResult
    .requestVerification
    ?.status ===
      'valid' &&
  transport.isConsumed() &&
  transport.getMutationCalls() ===
    0;

/*
 * ======================================================
 * TEST 4 — SINGLE USE
 * ======================================================
 */

const replay =
  transport.execute(
    plan,
    validRequest,
    fixedNow,
  );

const replayBlocked =
  replay.status ===
    'blocked' &&
  replay.blockReason ===
    'transport_consumed' &&
  replay.attempts ===
    2 &&
  replay.mutationCalls ===
    0 &&
  transport.getMutationCalls() ===
    0;

/*
 * ======================================================
 * TEST 5 — PERMISSIONS TAMPER + RE-FINGERPRINT
 * ======================================================
 */

const permissionsTampered =
  structuredClone(
    validRequest,
  );

(
  permissionsTampered
    .payload as {
      permissions:
        string;
    }
).permissions =
  '8';

refingerprintRequest(
  permissionsTampered,
);

const permissionsTransport =
  new BuildDisabledRolePhaseRealTransport();

const permissionsResult =
  permissionsTransport.execute(
    plan,
    permissionsTampered,
    fixedNow,
  );

const permissionsBlocked =
  permissionsResult
    .blockReason ===
      'request_invalid' &&
  permissionsResult
    .mutationCalls ===
      0;

/*
 * ======================================================
 * TEST 6 — HOIST TAMPER + RE-FINGERPRINT
 * ======================================================
 */

const hoistTampered =
  structuredClone(
    validRequest,
  );

hoistTampered
  .payload
  .hoist =
    !hoistTampered
      .payload
      .hoist;

refingerprintRequest(
  hoistTampered,
);

const hoistResult =
  new BuildDisabledRolePhaseRealTransport()
    .execute(
      plan,
      hoistTampered,
      fixedNow,
    );

const hoistBlocked =
  hoistResult.blockReason ===
    'request_invalid' &&
  hoistResult.mutationCalls ===
    0;

/*
 * ======================================================
 * TEST 7 — MENTIONABLE TAMPER + RE-FINGERPRINT
 * ======================================================
 */

const mentionableTampered =
  structuredClone(
    validRequest,
  );

mentionableTampered
  .payload
  .mentionable =
    !mentionableTampered
      .payload
      .mentionable;

refingerprintRequest(
  mentionableTampered,
);

const mentionableResult =
  new BuildDisabledRolePhaseRealTransport()
    .execute(
      plan,
      mentionableTampered,
      fixedNow,
    );

const mentionableBlocked =
  mentionableResult
    .blockReason ===
      'request_invalid' &&
  mentionableResult
    .mutationCalls ===
      0;

/*
 * ======================================================
 * TEST 8 — REQUEST FINGERPRINT TAMPER
 * ======================================================
 */

const fingerprintTampered =
  structuredClone(
    validRequest,
  );

fingerprintTampered
  .requestFingerprint =
    '0'.repeat(
      64,
    );

const fingerprintResult =
  new BuildDisabledRolePhaseRealTransport()
    .execute(
      plan,
      fingerprintTampered,
      fixedNow,
    );

const fingerprintBlocked =
  fingerprintResult
    .blockReason ===
      'request_invalid' &&
  fingerprintResult
    .mutationCalls ===
      0;

/*
 * ======================================================
 * TEST 9 — WRONG PLAN FINGERPRINT
 * ======================================================
 */

const wrongPlanRequest =
  structuredClone(
    validRequest,
  );

wrongPlanRequest
  .rolePhasePlanFingerprint =
    'f'.repeat(
      64,
    );

refingerprintRequest(
  wrongPlanRequest,
);

const wrongPlanResult =
  new BuildDisabledRolePhaseRealTransport()
    .execute(
      plan,
      wrongPlanRequest,
      fixedNow,
    );

const wrongPlanBlocked =
  wrongPlanResult
    .blockReason ===
      'request_invalid' &&
  wrongPlanResult
    .mutationCalls ===
      0;

/*
 * ======================================================
 * TEST 10 — FORBIDDEN ROLES NO PUEDEN CREAR REQUEST
 * ======================================================
 */

const forbiddenIds = [
  'create_role:role_owner',
  'create_role:role_administrator',
  'create_role:role_compai',
  'create_role:role_notify_news',
];

let forbiddenBlocked =
  true;

for (
  const operationId
  of forbiddenIds
) {
  try {
    createRolePhaseRealTransportRequest(
      plan,
      operationId,
      fixedNow,
    );

    forbiddenBlocked =
      false;
  } catch (
    error
  ) {
    forbiddenBlocked =
      forbiddenBlocked &&
      error instanceof
        RolePhaseRealTransportBoundaryError &&
      error.code ===
        'ROLE_PHASE_REAL_OPERATION_NOT_AUTOMATIC';
  }
}

/*
 * ======================================================
 * TEST 11 — RE-FINGERPRINTED PLAN TAMPER SIGUE BLOQUEADO
 * ======================================================
 */

const planTampered =
  structuredClone(
    plan,
  );

const tamperedAutomatic =
  planTampered
    .automatic[0];

if (
  !tamperedAutomatic
) {
  throw new Error(
    'Plan tamper sin automatic.',
  );
}

tamperedAutomatic.hoist =
  !tamperedAutomatic.hoist;

planTampered.planFingerprint =
  createRolePhasePlanFingerprint(
    planTampered,
  );

let refingerprintedPlanBlocked =
  false;

try {
  createRolePhaseRealTransportRequest(
    planTampered,
    tamperedAutomatic
      .operationId,
    fixedNow,
  );
} catch (
  error
) {
  refingerprintedPlanBlocked =
    error instanceof
      RolePhaseRealTransportBoundaryError;
}

/*
 * ======================================================
 * FINAL
 * ======================================================
 */

const buildConstantDisabled =
  ROLE_PHASE_REAL_TRANSPORT_BUILD_ENABLED ===
    false;

const success =
  all22Valid &&
  semanticFingerprintStable &&
  validStillBlocked &&
  replayBlocked &&
  permissionsBlocked &&
  hoistBlocked &&
  mentionableBlocked &&
  fingerprintBlocked &&
  wrongPlanBlocked &&
  forbiddenBlocked &&
  refingerprintedPlanBlocked &&
  buildConstantDisabled;

console.log('');
console.log(
  'Role Phase Real Transport Boundary v1 — BUILD DISABLED',
);
console.log('');

console.log(
  `22 requests exactos válidos: ${all22Valid ? 'SÍ' : 'NO'}`,
);

console.log(
  `Request fingerprint semántico estable: ${semanticFingerprintStable ? 'SÍ' : 'NO'}`,
);

console.log(
  `Request válido bloqueado por build: ${validStillBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Single-use preservado: ${replayBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Permissions tamper bloqueado: ${permissionsBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Hoist tamper bloqueado: ${hoistBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Mentionable tamper bloqueado: ${mentionableBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Request fingerprint tamper bloqueado: ${fingerprintBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Wrong plan fingerprint bloqueado: ${wrongPlanBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Roles privilegiados/Canary excluidos: ${forbiddenBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Plan tamper re-fingerprinted bloqueado: ${refingerprintedPlanBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Build constant disabled: ${buildConstantDisabled ? 'SÍ' : 'NO'}`,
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
  'GUILD REAL: NO',
);

console.log(
  'CLIENT.LOGIN: NO',
);

console.log(
  'TOKEN: NO',
);

console.log(
  'MUTATION CALLS: 0',
);

console.log(
  'BUILD ENABLED: NO',
);

console.log(
  'EJECUCIÓN REAL PERMITIDA: NO',
);

console.log('');

if (
  !success
) {
  process.exitCode =
    2;
}
