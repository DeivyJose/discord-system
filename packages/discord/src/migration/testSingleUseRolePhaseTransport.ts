import {
  readFile,
} from 'node:fs/promises';

import path from 'node:path';

import type {
  RolePhaseObservedRole,
  RolePhaseRoleGateway,
} from './rolePhaseRoleGatewayTypes.js';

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

import type {
  SingleUseRolePhaseTransportErrorCode,
} from './rolePhaseSingleOperationTransportTypes.js';

import {
  SingleUseRolePhaseTransport,
  SingleUseRolePhaseTransportError,
} from './singleUseRolePhaseTransport.js';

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

const plan =
  await readJson<
    RolePhasePlan
  >(
    '.data',
    'role-phase-plan',
    'latest.json',
  );

const FIXED_NOW =
  new Date(
    '2026-11-28T23:30:00.000Z',
  );

const firstAutomatic =
  plan.automatic[0];

if (
  !firstAutomatic
) {
  throw new Error(
    'Role Phase Plan sin payload automático.',
  );
}

const VALID_REQUEST =
  createRolePhaseRealTransportRequest(
    plan,
    firstAutomatic.operationId,
    FIXED_NOW,
  );

function observedFor(
  request:
    RolePhaseRealTransportRequest,
): RolePhaseObservedRole {
  return {
    id:
      `fake-${request.blueprintId}`,

    guildId:
      request.guildId,

    name:
      request.payload.name,

    managed:
      false,

    hoist:
      request.payload.hoist,

    mentionable:
      request.payload.mentionable,

    permissions:
      '0',
  };
}

class FakeRolePhaseGateway
implements RolePhaseRoleGateway {
  readonly guildId:
    string;

  manageRoles =
    true;

  existingRole:
    RolePhaseObservedRole |
    null =
    null;

  failCreate =
    false;

  createCalls =
    0;

  requests:
    RolePhaseRealTransportRequest[] =
    [];

  createdRole:
    RolePhaseObservedRole;

  constructor(
    request:
      RolePhaseRealTransportRequest,

    guildId =
      request.guildId,
  ) {
    this.guildId =
      guildId;

    this.createdRole =
      observedFor(
        request,
      );
  }

  async canManageRoles():
    Promise<boolean> {
    return this.manageRoles;
  }

  async findRoleByName(
    name:
      string,
  ): Promise<
    RolePhaseObservedRole |
    null
  > {
    if (
      !this.existingRole ||
      this.existingRole.name !==
        name
    ) {
      return null;
    }

    return structuredClone(
      this.existingRole,
    );
  }

  async createRole(
    request:
      RolePhaseRealTransportRequest,
  ): Promise<
    RolePhaseObservedRole
  > {
    this.createCalls +=
      1;

    this.requests.push(
      structuredClone(
        request,
      ),
    );

    if (
      this.failCreate
    ) {
      throw new Error(
        'Synthetic fake gateway create failure.',
      );
    }

    return structuredClone(
      this.createdRole,
    );
  }
}

async function blockedWith(
  task:
    () => Promise<unknown>,

  expectedCode:
    SingleUseRolePhaseTransportErrorCode,
): Promise<boolean> {
  try {
    await task();

    return false;
  } catch (
    error
  ) {
    return (
      error instanceof
        SingleUseRolePhaseTransportError &&
      error.code ===
        expectedCode
    );
  }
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

/*
 * ======================================================
 * TEST 1 — CAMINO VÁLIDO
 * ======================================================
 */

const validGateway =
  new FakeRolePhaseGateway(
    VALID_REQUEST,
  );

const validTransport =
  new SingleUseRolePhaseTransport(
    validGateway,
    plan,
  );

const validResult =
  await validTransport
    .execute(
      VALID_REQUEST,
    );

const deliveredRequest =
  validGateway.requests[0];

const validPasses =
  validResult.status ===
    'applied' &&
  validResult.operationId ===
    VALID_REQUEST.operationId &&
  validResult.blueprintId ===
    VALID_REQUEST.blueprintId &&
  validResult.guildId ===
    VALID_REQUEST.guildId &&
  validResult.actualId ===
    `fake-${VALID_REQUEST.blueprintId}` &&
  validResult.rolePhasePlanFingerprint ===
    VALID_REQUEST.rolePhasePlanFingerprint &&
  validResult.requestFingerprint ===
    VALID_REQUEST.requestFingerprint &&
  validResult.payload.permissions ===
    '0' &&
  validResult.observed.permissions ===
    '0' &&
  validResult.attempts ===
    1 &&
  validResult.mutationCalls ===
    1 &&
  validResult.executionAllowed ===
    false &&
  validGateway.createCalls ===
    1 &&
  validTransport.getAttempts() ===
    1 &&
  validTransport.getMutationCalls() ===
    1 &&
  validTransport.isConsumed() &&
  deliveredRequest
    ?.requestFingerprint ===
      VALID_REQUEST.requestFingerprint;

/*
 * ======================================================
 * TEST 2 — SEGUNDA LLAMADA BLOQUEADA
 * ======================================================
 */

const replayBlocked =
  await blockedWith(
    () =>
      validTransport.execute(
        VALID_REQUEST,
      ),

    'ROLE_PHASE_TRANSPORT_SINGLE_USE_CONSUMED',
  );

const replayNoMutation =
  replayBlocked &&
  validGateway.createCalls ===
    1 &&
  validTransport
    .getMutationCalls() ===
      1 &&
  validTransport
    .getAttempts() ===
      2;

/*
 * ======================================================
 * TEST 3 — LOS 22 REQUESTS FUNCIONAN CON GATEWAY FAKE
 * ======================================================
 */

let all22Applied =
  true;

for (
  const automatic
  of plan.automatic
) {
  const request =
    createRolePhaseRealTransportRequest(
      plan,
      automatic.operationId,
      FIXED_NOW,
    );

  const gateway =
    new FakeRolePhaseGateway(
      request,
    );

  const transport =
    new SingleUseRolePhaseTransport(
      gateway,
      plan,
    );

  const result =
    await transport.execute(
      request,
    );

  const delivered =
    gateway.requests[0];

  if (
    result.status !==
      'applied' ||
    gateway.createCalls !==
      1 ||
    transport.getMutationCalls() !==
      1 ||
    delivered?.operationId !==
      request.operationId ||
    delivered?.requestFingerprint !==
      request.requestFingerprint ||
    result.actualId !==
      `fake-${request.blueprintId}`
  ) {
    all22Applied =
      false;

    break;
  }
}

/*
 * ======================================================
 * TEST 4 — REQUEST ALTERADO + RE-FINGERPRINT
 * ======================================================
 */

const tamperedRequest =
  structuredClone(
    VALID_REQUEST,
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

const tamperGateway =
  new FakeRolePhaseGateway(
    tamperedRequest,
  );

const tamperTransport =
  new SingleUseRolePhaseTransport(
    tamperGateway,
    plan,
  );

const requestTamperBlocked =
  await blockedWith(
    () =>
      tamperTransport
        .execute(
          tamperedRequest,
        ),

    'ROLE_PHASE_TRANSPORT_REQUEST_REJECTED',
  ) &&
  tamperGateway.createCalls ===
    0 &&
  tamperTransport
    .getMutationCalls() ===
      0 &&
  tamperTransport.isConsumed();

/*
 * ======================================================
 * TEST 5 — GUILD MISMATCH
 * ======================================================
 */

const wrongGuildGateway =
  new FakeRolePhaseGateway(
    VALID_REQUEST,
    'different-fake-guild',
  );

const wrongGuildTransport =
  new SingleUseRolePhaseTransport(
    wrongGuildGateway,
    plan,
  );

const guildMismatchBlocked =
  await blockedWith(
    () =>
      wrongGuildTransport
        .execute(
          VALID_REQUEST,
        ),

    'ROLE_PHASE_TRANSPORT_GUILD_MISMATCH',
  ) &&
  wrongGuildGateway.createCalls ===
    0 &&
  wrongGuildTransport
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 6 — SIN MANAGE ROLES
 * ======================================================
 */

const noManageGateway =
  new FakeRolePhaseGateway(
    VALID_REQUEST,
  );

noManageGateway.manageRoles =
  false;

const noManageTransport =
  new SingleUseRolePhaseTransport(
    noManageGateway,
    plan,
  );

const noManageBlocked =
  await blockedWith(
    () =>
      noManageTransport
        .execute(
          VALID_REQUEST,
        ),

    'ROLE_PHASE_TRANSPORT_MANAGE_ROLES_REQUIRED',
  ) &&
  noManageGateway.createCalls ===
    0 &&
  noManageTransport
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 7 — TARGET EXISTENTE
 * ======================================================
 */

const existingGateway =
  new FakeRolePhaseGateway(
    VALID_REQUEST,
  );

existingGateway.existingRole = {
  ...observedFor(
    VALID_REQUEST,
  ),

  id:
    'already-existing-role',
};

const existingTransport =
  new SingleUseRolePhaseTransport(
    existingGateway,
    plan,
  );

const targetExistsBlocked =
  await blockedWith(
    () =>
      existingTransport
        .execute(
          VALID_REQUEST,
        ),

    'ROLE_PHASE_TRANSPORT_TARGET_EXISTS',
  ) &&
  existingGateway.createCalls ===
    0 &&
  existingTransport
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 8 — CREATE FAILURE = AMBIGUO + NO RETRY
 * ======================================================
 */

const failureGateway =
  new FakeRolePhaseGateway(
    VALID_REQUEST,
  );

failureGateway.failCreate =
  true;

const failureTransport =
  new SingleUseRolePhaseTransport(
    failureGateway,
    plan,
  );

const createFailureBlocked =
  await blockedWith(
    () =>
      failureTransport
        .execute(
          VALID_REQUEST,
        ),

    'ROLE_PHASE_TRANSPORT_CREATE_FAILED',
  ) &&
  failureGateway.createCalls ===
    1 &&
  failureTransport
    .getMutationCalls() ===
      1 &&
  failureTransport.isConsumed();

const retryAfterFailureBlocked =
  await blockedWith(
    () =>
      failureTransport
        .execute(
          VALID_REQUEST,
        ),

    'ROLE_PHASE_TRANSPORT_SINGLE_USE_CONSUMED',
  ) &&
  failureGateway.createCalls ===
    1 &&
  failureTransport
    .getMutationCalls() ===
      1;

/*
 * ======================================================
 * TEST 9 — POSTCONDITION INCORRECTA + NO RETRY
 * ======================================================
 */

const badResultGateway =
  new FakeRolePhaseGateway(
    VALID_REQUEST,
  );

badResultGateway.createdRole = {
  ...badResultGateway
    .createdRole,

  managed:
    true,
};

const badResultTransport =
  new SingleUseRolePhaseTransport(
    badResultGateway,
    plan,
  );

const postconditionBlocked =
  await blockedWith(
    () =>
      badResultTransport
        .execute(
          VALID_REQUEST,
        ),

    'ROLE_PHASE_TRANSPORT_POSTCONDITION_FAILED',
  ) &&
  badResultGateway.createCalls ===
    1 &&
  badResultTransport
    .getMutationCalls() ===
      1;

const retryAfterPostconditionBlocked =
  await blockedWith(
    () =>
      badResultTransport
        .execute(
          VALID_REQUEST,
        ),

    'ROLE_PHASE_TRANSPORT_SINGLE_USE_CONSUMED',
  ) &&
  badResultGateway.createCalls ===
    1 &&
  badResultTransport
    .getMutationCalls() ===
      1;

/*
 * ======================================================
 * TEST 10 — REQUEST FINGERPRINT CORRUPTO
 * ======================================================
 */

const badFingerprintRequest =
  structuredClone(
    VALID_REQUEST,
  );

badFingerprintRequest
  .requestFingerprint =
    '0'.repeat(
      64,
    );

const badFingerprintGateway =
  new FakeRolePhaseGateway(
    badFingerprintRequest,
  );

const badFingerprintTransport =
  new SingleUseRolePhaseTransport(
    badFingerprintGateway,
    plan,
  );

const fingerprintTamperBlocked =
  await blockedWith(
    () =>
      badFingerprintTransport
        .execute(
          badFingerprintRequest,
        ),

    'ROLE_PHASE_TRANSPORT_REQUEST_REJECTED',
  ) &&
  badFingerprintGateway
    .createCalls ===
      0 &&
  badFingerprintTransport
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * FINAL
 * ======================================================
 */

const success =
  validPasses &&
  replayNoMutation &&
  all22Applied &&
  requestTamperBlocked &&
  guildMismatchBlocked &&
  noManageBlocked &&
  targetExistsBlocked &&
  createFailureBlocked &&
  retryAfterFailureBlocked &&
  postconditionBlocked &&
  retryAfterPostconditionBlocked &&
  fingerprintTamperBlocked;

console.log('');
console.log(
  'Role Phase Single-Operation Transport Contract v1',
);
console.log('');

console.log(
  `Camino válido aplicado: ${validPasses ? 'SÍ' : 'NO'}`,
);

console.log(
  `Segunda llamada bloqueada sin nueva mutación: ${replayNoMutation ? 'SÍ' : 'NO'}`,
);

console.log(
  `22 requests exactos aplicables con gateway fake: ${all22Applied ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Request re-fingerprinted alterado bloqueado: ${requestTamperBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Guild mismatch bloqueado antes de create: ${guildMismatchBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Sin ManageRoles bloqueado antes de create: ${noManageBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Target existente bloqueado antes de create: ${targetExistsBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Create ambiguo marcado y sin retry: ${createFailureBlocked && retryAfterFailureBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Postcondition incorrecta sin retry/rollback: ${postconditionBlocked && retryAfterPostconditionBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Request fingerprint corrupto bloqueado: ${fingerprintTamperBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Prueba completa: ${success ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  'GATEWAY: FAKE',
);

console.log(
  'DISCORD.JS: NO',
);

console.log(
  'GUILD REAL: NO',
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
  'PROCESS.ENV: NO',
);

console.log(
  'ENTRYPOINT LIVE: NO',
);

console.log(
  'MUTACIONES DISCORD REALES: 0',
);

console.log(
  'RETRY AUTOMÁTICO: NO',
);

console.log(
  'ROLLBACK AUTOMÁTICO: NO',
);

console.log('');

if (
  !success
) {
  process.exitCode =
    2;
}
