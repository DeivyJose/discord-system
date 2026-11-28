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
  createRolePhaseRealTransportRequest,
  createRolePhaseRealTransportRequestFingerprint,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import {
  DiscordJsRolePhaseRoleGateway,
  DiscordJsRolePhaseRoleGatewayError,
} from './discordJsRolePhaseRoleGateway.js';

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
    '2026-11-28T21:30:00.000Z',
  );

interface FakeGuildOverrides {
  guildId?:
    string;

  manageRoles?:
    boolean;

  administrator?:
    boolean;

  existingRoles?:
    Role[];

  createdRole?:
    Role;

  createThrows?:
    boolean;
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

  createdRole:
    Role;

  createThrows:
    boolean;
}

function fakeRole(
  request:
    RolePhaseRealTransportRequest,

  overrides: {
    id?: string;

    guildId?: string;

    name?: string;

    managed?: boolean;

    hoist?: boolean;

    mentionable?: boolean;

    permissions?: bigint;
  } = {},
): Role {
  const guildId =
    overrides.guildId ??
    request.guildId;

  return {
    id:
      overrides.id ??
      'fake-role-id',

    guild: {
      id:
        guildId,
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
  const guildId =
    overrides.guildId ??
    request.guildId;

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

    createdRole:
      overrides.createdRole ??
      fakeRole(
        request,
        {
          guildId,
        },
      ),

    createThrows:
      overrides.createThrows ??
      false,
  };

  const manageRoles =
    overrides.manageRoles ??
    true;

  const administrator =
    overrides.administrator ??
    false;

  const guild = {
    id:
      guildId,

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
            'Synthetic Discord create failure.',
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

const firstAutomatic =
  plan.automatic[0];

if (
  !firstAutomatic
) {
  throw new Error(
    'Role Phase Plan sin roles automáticos.',
  );
}

const firstRequest =
  createRolePhaseRealTransportRequest(
    plan,
    firstAutomatic
      .operationId,
    FIXED_NOW,
  );

/*
 * ======================================================
 * TEST 1 — MANAGE ROLES EXPLÍCITO
 * ======================================================
 */

const permissionFixture =
  createFakeGuild(
    firstRequest,
  );

const permissionGateway =
  new DiscordJsRolePhaseRoleGateway(
    permissionFixture.guild,
    plan,
  );

const manageRolesAllowed =
  await permissionGateway
    .canManageRoles();

/*
 * ======================================================
 * TEST 2 — ADMINISTRATOR BLOQUEA
 * ======================================================
 */

const administratorFixture =
  createFakeGuild(
    firstRequest,
    {
      manageRoles:
        true,

      administrator:
        true,
    },
  );

const administratorGateway =
  new DiscordJsRolePhaseRoleGateway(
    administratorFixture.guild,
    plan,
  );

const administratorBlocked =
  (
    await administratorGateway
      .canManageRoles()
  ) ===
    false;

/*
 * ======================================================
 * TEST 3 — SIN MANAGE ROLES
 * ======================================================
 */

const noManageFixture =
  createFakeGuild(
    firstRequest,
    {
      manageRoles:
        false,
    },
  );

const noManageGateway =
  new DiscordJsRolePhaseRoleGateway(
    noManageFixture.guild,
    plan,
  );

const noManageBlocked =
  (
    await noManageGateway
      .canManageRoles()
  ) ===
    false;

/*
 * ======================================================
 * TEST 4 — LOS 22 REQUESTS CREAN PAYLOAD EXACTO EN FAKE
 * ======================================================
 */

let all22ExactCreates =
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

  const fixture =
    createFakeGuild(
      request,
    );

  const gateway =
    new DiscordJsRolePhaseRoleGateway(
      fixture.guild,
      plan,
    );

  const observed =
    await gateway
      .createRole(
        request,
      );

  const options =
    fixture.state
      .createOptions[0];

  const exact =
    fixture.state
      .createCalls ===
        1 &&
    gateway.getMutationCalls() ===
      1 &&
    gateway.isCreateConsumed() &&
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
      request.payload.reason &&
    observed.id.trim()
      .length >
        0 &&
    observed.guildId ===
      request.guildId &&
    observed.name ===
      request.payload.name &&
    observed.managed ===
      false &&
    observed.permissions ===
      '0' &&
    observed.hoist ===
      request.payload.hoist &&
    observed.mentionable ===
      request.payload.mentionable;

  if (
    !exact
  ) {
    all22ExactCreates =
      false;

    break;
  }
}

/*
 * ======================================================
 * TEST 5 — SINGLE USE
 * ======================================================
 */

const singleFixture =
  createFakeGuild(
    firstRequest,
  );

const singleGateway =
  new DiscordJsRolePhaseRoleGateway(
    singleFixture.guild,
    plan,
  );

await singleGateway
  .createRole(
    firstRequest,
  );

let replayBlocked =
  false;

try {
  await singleGateway
    .createRole(
      firstRequest,
    );
} catch (
  error
) {
  replayBlocked =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_SINGLE_USE_CONSUMED';
}

const singleUsePreserved =
  replayBlocked &&
  singleFixture.state
    .createCalls ===
      1 &&
  singleGateway
    .getMutationCalls() ===
      1 &&
  singleGateway
    .getCreateAttempts() ===
      2;

/*
 * ======================================================
 * TEST 6 — TARGET EXISTENTE BLOQUEA ANTES DE CREATE
 * ======================================================
 */

const existingRole =
  fakeRole(
    firstRequest,
    {
      id:
        'already-existing-role',
    },
  );

const targetFixture =
  createFakeGuild(
    firstRequest,
    {
      existingRoles: [
        existingRole,
      ],
    },
  );

const targetGateway =
  new DiscordJsRolePhaseRoleGateway(
    targetFixture.guild,
    plan,
  );

let targetBlocked =
  false;

try {
  await targetGateway
    .createRole(
      firstRequest,
    );
} catch (
  error
) {
  targetBlocked =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_TARGET_EXISTS';
}

const existingTargetNoMutation =
  targetBlocked &&
  targetFixture.state
    .createCalls ===
      0 &&
  targetGateway
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 7 — ADMINISTRATOR BLOQUEA ANTES DE CREATE
 * ======================================================
 */

const adminCreateFixture =
  createFakeGuild(
    firstRequest,
    {
      manageRoles:
        true,

      administrator:
        true,
    },
  );

const adminCreateGateway =
  new DiscordJsRolePhaseRoleGateway(
    adminCreateFixture.guild,
    plan,
  );

let adminCreateBlocked =
  false;

try {
  await adminCreateGateway
    .createRole(
      firstRequest,
    );
} catch (
  error
) {
  adminCreateBlocked =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_MANAGE_ROLES_REQUIRED';
}

const adminNoMutation =
  adminCreateBlocked &&
  adminCreateFixture.state
    .createCalls ===
      0 &&
  adminCreateGateway
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 8 — SIN MANAGE ROLES BLOQUEA ANTES DE CREATE
 * ======================================================
 */

const noManageCreateFixture =
  createFakeGuild(
    firstRequest,
    {
      manageRoles:
        false,
    },
  );

const noManageCreateGateway =
  new DiscordJsRolePhaseRoleGateway(
    noManageCreateFixture.guild,
    plan,
  );

let noManageCreateBlocked =
  false;

try {
  await noManageCreateGateway
    .createRole(
      firstRequest,
    );
} catch (
  error
) {
  noManageCreateBlocked =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_MANAGE_ROLES_REQUIRED';
}

const noManageNoMutation =
  noManageCreateBlocked &&
  noManageCreateFixture.state
    .createCalls ===
      0 &&
  noManageCreateGateway
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 9 — GUILD MISMATCH
 * ======================================================
 */

const wrongGuildFixture =
  createFakeGuild(
    firstRequest,
    {
      guildId:
        'different-fake-guild',
    },
  );

const wrongGuildGateway =
  new DiscordJsRolePhaseRoleGateway(
    wrongGuildFixture.guild,
    plan,
  );

let guildMismatchBlocked =
  false;

try {
  await wrongGuildGateway
    .createRole(
      firstRequest,
    );
} catch (
  error
) {
  guildMismatchBlocked =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_GUILD_MISMATCH';
}

const guildMismatchNoMutation =
  guildMismatchBlocked &&
  wrongGuildFixture.state
    .createCalls ===
      0 &&
  wrongGuildGateway
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 10 — REQUEST TAMPER + RE-FINGERPRINT
 * ======================================================
 */

const tamperedRequest =
  structuredClone(
    firstRequest,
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

const tamperFixture =
  createFakeGuild(
    tamperedRequest,
  );

const tamperGateway =
  new DiscordJsRolePhaseRoleGateway(
    tamperFixture.guild,
    plan,
  );

let requestTamperBlocked =
  false;

try {
  await tamperGateway
    .createRole(
      tamperedRequest,
    );
} catch (
  error
) {
  requestTamperBlocked =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_REQUEST_REJECTED';
}

const tamperNoMutation =
  requestTamperBlocked &&
  tamperFixture.state
    .createCalls ===
      0 &&
  tamperGateway
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 11 — CREATE FAILURE AMBIGUO, SIN RETRY
 * ======================================================
 */

const failureFixture =
  createFakeGuild(
    firstRequest,
    {
      createThrows:
        true,
    },
  );

const failureGateway =
  new DiscordJsRolePhaseRoleGateway(
    failureFixture.guild,
    plan,
  );

let createFailureDetected =
  false;

try {
  await failureGateway
    .createRole(
      firstRequest,
    );
} catch (
  error
) {
  createFailureDetected =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_CREATE_FAILED';
}

let retryAfterFailureBlocked =
  false;

try {
  await failureGateway
    .createRole(
      firstRequest,
    );
} catch (
  error
) {
  retryAfterFailureBlocked =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_SINGLE_USE_CONSUMED';
}

const ambiguousFailureSafe =
  createFailureDetected &&
  retryAfterFailureBlocked &&
  failureFixture.state
    .createCalls ===
      1 &&
  failureGateway
    .getMutationCalls() ===
      1;

/*
 * ======================================================
 * TEST 12 — POSTCONDITION INCORRECTA, SIN RETRY
 * ======================================================
 */

const badResultFixture =
  createFakeGuild(
    firstRequest,
    {
      createdRole:
        fakeRole(
          firstRequest,
          {
            id:
              'bad-remote-result',

            managed:
              true,

            permissions:
              PermissionFlagsBits
                .ManageRoles,
          },
        ),
    },
  );

const badResultGateway =
  new DiscordJsRolePhaseRoleGateway(
    badResultFixture.guild,
    plan,
  );

let postconditionBlocked =
  false;

try {
  await badResultGateway
    .createRole(
      firstRequest,
    );
} catch (
  error
) {
  postconditionBlocked =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_POSTCONDITION_FAILED';
}

let retryAfterPostconditionBlocked =
  false;

try {
  await badResultGateway
    .createRole(
      firstRequest,
    );
} catch (
  error
) {
  retryAfterPostconditionBlocked =
    error instanceof
      DiscordJsRolePhaseRoleGatewayError &&
    error.code ===
      'ROLE_PHASE_GATEWAY_SINGLE_USE_CONSUMED';
}

const badPostconditionSafe =
  postconditionBlocked &&
  retryAfterPostconditionBlocked &&
  badResultFixture.state
    .createCalls ===
      1 &&
  badResultGateway
    .getMutationCalls() ===
      1;

/*
 * ======================================================
 * FINAL
 * ======================================================
 */

const success =
  manageRolesAllowed &&
  administratorBlocked &&
  noManageBlocked &&
  all22ExactCreates &&
  singleUsePreserved &&
  existingTargetNoMutation &&
  adminNoMutation &&
  noManageNoMutation &&
  guildMismatchNoMutation &&
  tamperNoMutation &&
  ambiguousFailureSafe &&
  badPostconditionSafe;

console.log('');
console.log(
  'Discord.js Role Phase Single-Operation Gateway v1',
);
console.log('');

console.log(
  `ManageRoles explícito aceptado: ${manageRolesAllowed ? 'SÍ' : 'NO'}`,
);

console.log(
  `Administrator bloqueado: ${administratorBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Sin ManageRoles bloqueado: ${noManageBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `22 requests producen create exacto: ${all22ExactCreates ? 'SÍ' : 'NO'}`,
);

console.log(
  `Single-use máximo una mutación: ${singleUsePreserved ? 'SÍ' : 'NO'}`,
);

console.log(
  `Target existente bloqueado antes de create: ${existingTargetNoMutation ? 'SÍ' : 'NO'}`,
);

console.log(
  `Administrator bloqueado antes de create: ${adminNoMutation ? 'SÍ' : 'NO'}`,
);

console.log(
  `Sin ManageRoles bloqueado antes de create: ${noManageNoMutation ? 'SÍ' : 'NO'}`,
);

console.log(
  `Guild mismatch bloqueado antes de create: ${guildMismatchNoMutation ? 'SÍ' : 'NO'}`,
);

console.log(
  `Request tamper re-fingerprinted bloqueado: ${tamperNoMutation ? 'SÍ' : 'NO'}`,
);

console.log(
  `Create ambiguo sin retry: ${ambiguousFailureSafe ? 'SÍ' : 'NO'}`,
);

console.log(
  `Postcondition incorrecta sin retry/rollback: ${badPostconditionSafe ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Prueba completa: ${success ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  'GUILD: FAKE',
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
