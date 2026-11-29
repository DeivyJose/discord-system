import {
  readFile,
} from 'node:fs/promises';

import path from 'node:path';

import {
  PermissionFlagsBits,
} from 'discord.js';

import type {
  Guild,
  Role,
  RoleCreateOptions,
} from 'discord.js';

import {
  DiscordJsRolePhaseRoleGateway,
} from './discordJsRolePhaseRoleGateway.js';

import {
  BuildDisabledRolePhaseRealComposition,
  ROLE_PHASE_REAL_COMPOSITION_BUILD_ENABLED,
} from './rolePhaseRealCompositionBuildDisabled.js';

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
  SingleUseRolePhaseTransport,
  SingleUseRolePhaseTransportError,
} from './singleUseRolePhaseTransport.js';

import type {
  SingleUseRolePhaseTransportErrorCode,
} from './rolePhaseSingleOperationTransportTypes.js';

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

const plan =
  await readJson<
    RolePhasePlan
  >(
    '.data',
    'role-phase-plan',
    'latest.json',
  );

const NOW =
  new Date(
    '2026-11-29T00:30:00.000Z',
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

const FIRST_REQUEST =
  createRolePhaseRealTransportRequest(
    plan,
    firstAutomatic.operationId,
    NOW,
  );

interface FakeGuildOverrides {
  manageRoles?:
    boolean;

  administrator?:
    boolean;

  existingRoles?:
    Role[];

  createThrows?:
    boolean;

  createdRole?:
    Role;
}

interface FakeGuildState {
  createCalls:
    number;

  createOptions:
    RoleCreateOptions[];

  fetchCalls:
    number;

  fetchMeCalls:
    number;

  existingRoles:
    Role[];

  createThrows:
    boolean;

  createdRole:
    Role;
}

function fakeRole(
  request:
    RolePhaseRealTransportRequest,

  overrides: {
    id?: string;

    name?: string;

    managed?: boolean;

    hoist?: boolean;

    mentionable?: boolean;

    permissions?: bigint;
  } = {},
): Role {
  return {
    id:
      overrides.id ??
      `fake-${request.blueprintId}`,

    guild: {
      id:
        request.guildId,
    },

    name:
      overrides.name ??
      request.payload.name,

    managed:
      overrides.managed ??
      false,

    hoist:
      overrides.hoist ??
      request.payload.hoist,

    mentionable:
      overrides.mentionable ??
      request.payload.mentionable,

    permissions: {
      bitfield:
        overrides.permissions ??
        0n,
    },
  } as unknown as
    Role;
}

function createFakeGuild(
  request:
    RolePhaseRealTransportRequest,

  overrides:
    FakeGuildOverrides =
      {},
): {
  guild:
    Guild;

  state:
    FakeGuildState;
} {
  const manageRoles =
    overrides.manageRoles ??
    true;

  const administrator =
    overrides.administrator ??
    false;

  const state:
    FakeGuildState = {
    createCalls:
      0,

    createOptions:
      [],

    fetchCalls:
      0,

    fetchMeCalls:
      0,

    existingRoles:
      overrides.existingRoles ??
      [],

    createThrows:
      overrides.createThrows ??
      false,

    createdRole:
      overrides.createdRole ??
      fakeRole(
        request,
      ),
  };

  const guild = {
    id:
      request.guildId,

    members: {
      async fetchMe() {
        state.fetchMeCalls +=
          1;

        return {
          permissions: {
            has(
              permission:
                bigint,
            ) {
              if (
                permission ===
                  PermissionFlagsBits
                    .Administrator
              ) {
                return administrator;
              }

              if (
                permission ===
                  PermissionFlagsBits
                    .ManageRoles
              ) {
                return manageRoles;
              }

              return false;
            },
          },
        };
      },
    },

    roles: {
      async fetch() {
        state.fetchCalls +=
          1;

        return {
          find(
            predicate:
              (
                role:
                  Role,
              ) =>
                boolean,
          ) {
            return state
              .existingRoles
              .find(
                predicate,
              );
          },
        };
      },

      async create(
        options:
          RoleCreateOptions,
      ) {
        state.createCalls +=
          1;

        state.createOptions.push(
          structuredClone(
            options,
          ),
        );

        if (
          state.createThrows
        ) {
          throw new Error(
            'Synthetic Discord boundary failure.',
          );
        }

        return state
          .createdRole;
      },
    },
  };

  return {
    guild:
      guild as unknown as
        Guild,

    state,
  };
}

async function blockedWith(
  task:
    () => Promise<unknown>,

  code:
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
        code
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
 * TEST 1 — PRODUCCIÓN BUILD-DISABLED
 * ======================================================
 */

const disabledComposition =
  new BuildDisabledRolePhaseRealComposition();

const disabledResult =
  disabledComposition.execute(
    plan,
    FIRST_REQUEST,
    NOW,
  );

const productionDisabled =
  disabledResult.status ===
    'blocked' &&
  disabledResult.blockReason ===
    'build_disabled' &&
  disabledResult.buildEnabled ===
    false &&
  disabledResult.connectionAttempted ===
    false &&
  disabledResult.gatewayConstructed ===
    false &&
  disabledResult.realGuildAccepted ===
    false &&
  disabledResult.transportConsumed &&
  disabledResult.transportAttempts ===
    1 &&
  disabledResult.mutationCalls ===
    0 &&
  disabledResult.requestVerification
    ?.status ===
      'valid' &&
  disabledResult.executionAllowed ===
    false &&
  disabledComposition
    .getMutationCalls() ===
      0;

const disabledReplay =
  disabledComposition.execute(
    plan,
    FIRST_REQUEST,
    NOW,
  );

const disabledReplaySafe =
  disabledReplay.blockReason ===
    'transport_consumed' &&
  disabledReplay.mutationCalls ===
    0 &&
  disabledReplay.transportAttempts ===
    2;

/*
 * ======================================================
 * TEST 2 — INVALID REQUEST TAMBIÉN QUEDA EN 0
 * ======================================================
 */

const tampered =
  structuredClone(
    FIRST_REQUEST,
  );

(
  tampered.payload as {
    permissions:
      string;
  }
).permissions =
  '8';

refingerprint(
  tampered,
);

const invalidComposition =
  new BuildDisabledRolePhaseRealComposition();

const invalidResult =
  invalidComposition.execute(
    plan,
    tampered,
    NOW,
  );

const invalidProductionSafe =
  invalidResult.blockReason ===
    'request_invalid' &&
  invalidResult.connectionAttempted ===
    false &&
  invalidResult.gatewayConstructed ===
    false &&
  invalidResult.mutationCalls ===
    0;

/*
 * ======================================================
 * TEST 3 — 22 COMPOSICIONES COMPLETAS CON GUILD FAKE
 *
 * Cada operación recibe gateway + transport NUEVOS.
 * ======================================================
 */

let all22FakeCompositions =
  true;

for (
  const automatic
  of plan.automatic
) {
  const request =
    createRolePhaseRealTransportRequest(
      plan,
      automatic.operationId,
      NOW,
    );

  const fixture =
    createFakeGuild(
      request,
    );

  const gateway =
    new DiscordJsRolePhaseRoleGateway(
      fixture.guild,
      plan,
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

  const options =
    fixture.state
      .createOptions[0];

  const exact =
    result.status ===
      'applied' &&
    result.operationId ===
      request.operationId &&
    result.blueprintId ===
      request.blueprintId &&
    result.actualId ===
      `fake-${request.blueprintId}` &&
    result.executionAllowed ===
      false &&
    transport.isConsumed() &&
    transport.getMutationCalls() ===
      1 &&
    gateway.isCreateConsumed() &&
    gateway.getMutationCalls() ===
      1 &&
    fixture.state.createCalls ===
      1 &&
    options !==
      undefined &&
    options.name ===
      request.payload.name &&
    options.permissions ===
      0n &&
    options.hoist ===
      request.payload.hoist &&
    options.mentionable ===
      request.payload.mentionable &&
    options.reason ===
      request.payload.reason;

  if (
    !exact
  ) {
    all22FakeCompositions =
      false;

    break;
  }
}

/*
 * ======================================================
 * TEST 4 — ADMINISTRATOR BLOQUEA ANTES DEL GATEWAY CREATE
 * ======================================================
 */

const adminFixture =
  createFakeGuild(
    FIRST_REQUEST,
    {
      manageRoles:
        true,

      administrator:
        true,
    },
  );

const adminGateway =
  new DiscordJsRolePhaseRoleGateway(
    adminFixture.guild,
    plan,
  );

const adminTransport =
  new SingleUseRolePhaseTransport(
    adminGateway,
    plan,
  );

const administratorBlocked =
  await blockedWith(
    () =>
      adminTransport.execute(
        FIRST_REQUEST,
      ),

    'ROLE_PHASE_TRANSPORT_MANAGE_ROLES_REQUIRED',
  ) &&
  adminFixture.state.createCalls ===
    0 &&
  adminTransport.getMutationCalls() ===
    0 &&
  adminGateway.getCreateAttempts() ===
    0 &&
  adminGateway.getMutationCalls() ===
    0;

/*
 * ======================================================
 * TEST 5 — TARGET EXISTENTE BLOQUEA ANTES DE CREATE
 * ======================================================
 */

const existingFixture =
  createFakeGuild(
    FIRST_REQUEST,
    {
      existingRoles: [
        fakeRole(
          FIRST_REQUEST,
          {
            id:
              'already-existing-role',
          },
        ),
      ],
    },
  );

const existingGateway =
  new DiscordJsRolePhaseRoleGateway(
    existingFixture.guild,
    plan,
  );

const existingTransport =
  new SingleUseRolePhaseTransport(
    existingGateway,
    plan,
  );

const existingBlocked =
  await blockedWith(
    () =>
      existingTransport.execute(
        FIRST_REQUEST,
      ),

    'ROLE_PHASE_TRANSPORT_TARGET_EXISTS',
  ) &&
  existingFixture.state.createCalls ===
    0 &&
  existingTransport.getMutationCalls() ===
    0 &&
  existingGateway.getCreateAttempts() ===
    0;

/*
 * ======================================================
 * TEST 6 — FALLO REMOTO AMBIGUO
 * ======================================================
 */

const ambiguousFixture =
  createFakeGuild(
    FIRST_REQUEST,
    {
      createThrows:
        true,
    },
  );

const ambiguousGateway =
  new DiscordJsRolePhaseRoleGateway(
    ambiguousFixture.guild,
    plan,
  );

const ambiguousTransport =
  new SingleUseRolePhaseTransport(
    ambiguousGateway,
    plan,
  );

const ambiguousDetected =
  await blockedWith(
    () =>
      ambiguousTransport.execute(
        FIRST_REQUEST,
      ),

    'ROLE_PHASE_TRANSPORT_CREATE_FAILED',
  ) &&
  ambiguousFixture.state.createCalls ===
    1 &&
  ambiguousTransport.getMutationCalls() ===
    1 &&
  ambiguousGateway.getMutationCalls() ===
    1 &&
  ambiguousTransport.isConsumed() &&
  ambiguousGateway.isCreateConsumed();

const ambiguousRetryBlocked =
  await blockedWith(
    () =>
      ambiguousTransport.execute(
        FIRST_REQUEST,
      ),

    'ROLE_PHASE_TRANSPORT_SINGLE_USE_CONSUMED',
  ) &&
  ambiguousFixture.state.createCalls ===
    1 &&
  ambiguousTransport.getMutationCalls() ===
    1 &&
  ambiguousGateway.getMutationCalls() ===
    1;

/*
 * ======================================================
 * TEST 7 — POSTCONDITION REMOTA INSEGURA
 *
 * El gateway la detecta y lanza; el transporte la
 * trata conservadoramente como create failure ambiguo.
 * ======================================================
 */

const unsafeFixture =
  createFakeGuild(
    FIRST_REQUEST,
    {
      createdRole:
        fakeRole(
          FIRST_REQUEST,
          {
            id:
              'unsafe-result',

            managed:
              true,

            permissions:
              PermissionFlagsBits
                .ManageRoles,
          },
        ),
    },
  );

const unsafeGateway =
  new DiscordJsRolePhaseRoleGateway(
    unsafeFixture.guild,
    plan,
  );

const unsafeTransport =
  new SingleUseRolePhaseTransport(
    unsafeGateway,
    plan,
  );

const unsafePostconditionBlocked =
  await blockedWith(
    () =>
      unsafeTransport.execute(
        FIRST_REQUEST,
      ),

    'ROLE_PHASE_TRANSPORT_CREATE_FAILED',
  ) &&
  unsafeFixture.state.createCalls ===
    1 &&
  unsafeTransport.getMutationCalls() ===
    1 &&
  unsafeGateway.getMutationCalls() ===
    1 &&
  unsafeTransport.isConsumed() &&
  unsafeGateway.isCreateConsumed();

const unsafeRetryBlocked =
  await blockedWith(
    () =>
      unsafeTransport.execute(
        FIRST_REQUEST,
      ),

    'ROLE_PHASE_TRANSPORT_SINGLE_USE_CONSUMED',
  ) &&
  unsafeFixture.state.createCalls ===
    1;

/*
 * ======================================================
 * FINAL
 * ======================================================
 */

const buildFlagDisabled =
  ROLE_PHASE_REAL_COMPOSITION_BUILD_ENABLED ===
    false;

const success =
  productionDisabled &&
  disabledReplaySafe &&
  invalidProductionSafe &&
  all22FakeCompositions &&
  administratorBlocked &&
  existingBlocked &&
  ambiguousDetected &&
  ambiguousRetryBlocked &&
  unsafePostconditionBlocked &&
  unsafeRetryBlocked &&
  buildFlagDisabled;

console.log('');
console.log(
  'Role Phase Real Composition v1 — BUILD DISABLED',
);
console.log('');

console.log(
  `Producción bloqueada sin gateway: ${productionDisabled ? 'SÍ' : 'NO'}`,
);

console.log(
  `Replay build-disabled sin mutación: ${disabledReplaySafe ? 'SÍ' : 'NO'}`,
);

console.log(
  `Request inválido queda en mutaciones 0: ${invalidProductionSafe ? 'SÍ' : 'NO'}`,
);

console.log(
  `Build flag disabled: ${buildFlagDisabled ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `22 composiciones completas con Guild fake: ${all22FakeCompositions ? 'SÍ' : 'NO'}`,
);

console.log(
  `Administrator bloqueado antes de create: ${administratorBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Target existente bloqueado antes de create: ${existingBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Fallo remoto ambiguo detectado: ${ambiguousDetected ? 'SÍ' : 'NO'}`,
);

console.log(
  `Retry tras fallo ambiguo bloqueado: ${ambiguousRetryBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Postcondition remota insegura bloqueada: ${unsafePostconditionBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Retry tras postcondition insegura bloqueado: ${unsafeRetryBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Prueba completa: ${success ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  'PRODUCTION GATEWAY CONSTRUCTED: NO',
);

console.log(
  'PRODUCTION REAL GUILD ACCEPTED: NO',
);

console.log(
  'PRODUCTION CONNECTION ATTEMPTED: NO',
);

console.log(
  'PRODUCTION MUTATION CALLS: 0',
);

console.log(
  'TEST GUILD: FAKE',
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
