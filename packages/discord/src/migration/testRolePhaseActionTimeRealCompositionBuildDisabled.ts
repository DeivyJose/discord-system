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

import type {
  DiscordGuildSnapshot,
  DiscordRoleSnapshot,
} from '../inspector/types.js';

import {
  SingleUseRolePhaseHumanAuthorizer,
} from './rolePhaseActionTimeAuthorization.js';

import type {
  RolePhaseActionTimeAuthorizationIO,
  RolePhaseActionTimeSnapshotProvider,
} from './rolePhaseActionTimeAuthorizationTypes.js';

import {
  runRolePhaseActionTimeOrchestrator,
} from './rolePhaseActionTimeOrchestrator.js';

import {
  BuildDisabledRolePhaseActionTimeRealComposition,
  ROLE_PHASE_ACTION_TIME_REAL_COMPOSITION_BUILD_ENABLED,
} from './rolePhaseActionTimeRealCompositionBuildDisabled.js';

import {
  DiscordJsRolePhaseRoleGateway,
} from './discordJsRolePhaseRoleGateway.js';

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
} from './singleUseRolePhaseTransport.js';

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
    '2026-11-30T20:00:00.000Z',
  );

const NOW_ISO =
  NOW.toISOString();

const NONCE =
  '0123456789abcdef01234567';

function requestFor(
  operationId =
    FIRST_OPERATION_ID,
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

interface FakeGuildOverrides {
  manageRoles?: boolean;

  administrator?: boolean;

  existingRoles?: Role[];

  createThrows?: boolean;

  createdRole?: Role;
}

interface FakeGuildState {
  createCalls: number;

  createOptions:
    RoleCreateOptions[];

  fetchCalls: number;

  fetchMeCalls: number;

  existingRoles:
    Role[];

  createThrows: boolean;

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

function baseRole():
  DiscordRoleSnapshot {
  return {
    id:
      'role-everyone',

    name:
      '@everyone',

    position:
      0,

    color:
      0,

    hexColor:
      '#000000',

    hoist:
      false,

    mentionable:
      false,

    managed:
      false,

    permissions:
      [],
  };
}

function roleSnapshotFromFake(
  role:
    Role,
): DiscordRoleSnapshot {
  const bitfield =
    role.permissions
      .bitfield;

  return {
    id:
      role.id,

    name:
      role.name,

    position:
      1,

    color:
      0,

    hexColor:
      '#000000',

    hoist:
      role.hoist,

    mentionable:
      role.mentionable,

    managed:
      role.managed,

    permissions:
      bitfield ===
        0n
        ? []
        : [
            bitfield.toString(),
          ],
  };
}

function baseSnapshot(
  request:
    RolePhaseRealTransportRequest,

  capturedAt =
    NOW_ISO,
): DiscordGuildSnapshot {
  return {
    schemaVersion: 1,

    capturedAt,

    guild: {
      id:
        request.guildId,

      name:
        'The Clock Test',

      ownerId:
        'owner-test',

      memberCount:
        36,

      description:
        null,

      preferredLocale:
        'es-ES',

      verificationLevel:
        0,

      premiumTier:
        0,

      features:
        [],

      systemChannelId:
        null,

      rulesChannelId:
        null,

      publicUpdatesChannelId:
        null,

      afkChannelId:
        null,

      createdAt:
        '2020-01-01T00:00:00.000Z',
    },

    channels: [
      {
        id:
          'channel-general',

        name:
          'general',

        type:
          0,

        typeName:
          'GuildText',

        parentId:
          null,

        position:
          0,

        topic:
          null,

        nsfw:
          false,

        userLimit:
          null,

        viewable:
          true,

        permissionOverwrites:
          [],
      },
    ],

    roles: [
      baseRole(),
    ],
  };
}

interface SnapshotProviderOverrides {
  pre2Mutator?:
    (
      snapshot:
        DiscordGuildSnapshot,
    ) => void;

  postMutator?:
    (
      snapshot:
        DiscordGuildSnapshot,
    ) => void;

  throwAt?:
    number;
}

class FakeDiscordSnapshotProvider
implements RolePhaseActionTimeSnapshotProvider {
  captures =
    0;

  constructor(
    private readonly request:
      RolePhaseRealTransportRequest,

    private readonly state:
      FakeGuildState,

    private readonly overrides:
      SnapshotProviderOverrides =
        {},
  ) {}

  async capture():
    Promise<
      DiscordGuildSnapshot
    > {
    const index =
      this.captures;

    this.captures +=
      1;

    if (
      this.overrides
        .throwAt ===
        index
    ) {
      throw new Error(
        `Synthetic snapshot failure at ${index}.`,
      );
    }

    const snapshot =
      baseSnapshot(
        this.request,
      );

    if (
      index ===
        1
    ) {
      this.overrides
        .pre2Mutator?.(
          snapshot,
        );
    }

    /*
     * PRE1 = index 0
     * PRE2 = index 1
     * POST/diagnóstico = index >= 2
     */
    if (
      index >=
        2 &&
      this.state.createCalls >
        0
    ) {
      snapshot.roles.push(
        roleSnapshotFromFake(
          this.state
            .createdRole,
        ),
      );

      this.overrides
        .postMutator?.(
          snapshot,
        );
    }

    return structuredClone(
      snapshot,
    );
  }
}

class FakeIO
implements RolePhaseActionTimeAuthorizationIO {
  writes:
    string[] =
    [];

  reads =
    0;

  answer:
    string |
    null =
    null;

  constructor(
    readonly inputIsTTY =
      true,

    readonly outputIsTTY =
      true,
  ) {}

  write(
    value:
      string,
  ): void {
    this.writes.push(
      value,
    );
  }

  async readLine(
    _prompt:
      string,
  ): Promise<string> {
    this.reads +=
      1;

    if (
      this.answer !==
        null
    ) {
      return this.answer;
    }

    return this.writes[
      this.writes.length -
        1
    ]?.trim() ??
      '';
  }
}

function humanAuthorizer(
  io =
    new FakeIO(),
) {
  return new SingleUseRolePhaseHumanAuthorizer({
    io,

    nonceFactory:
      () =>
        NONCE,

    now:
      () =>
        new Date(
          NOW,
        ),
  });
}

function createFullFixture(
  request:
    RolePhaseRealTransportRequest,

  guildOverrides:
    FakeGuildOverrides =
      {},

  snapshotOverrides:
    SnapshotProviderOverrides =
      {},

  io =
    new FakeIO(),
) {
  const fakeGuild =
    createFakeGuild(
      request,
      guildOverrides,
    );

  const gateway =
    new DiscordJsRolePhaseRoleGateway(
      fakeGuild.guild,
      PLAN,
    );

  const transport =
    new SingleUseRolePhaseTransport(
      gateway,
      PLAN,
    );

  const snapshotProvider =
    new FakeDiscordSnapshotProvider(
      request,
      fakeGuild.state,
      snapshotOverrides,
    );

  return {
    ...fakeGuild,

    gateway,

    transport,

    snapshotProvider,

    io,

    authorizer:
      humanAuthorizer(
        io,
      ),
  };
}

async function runFullFixture(
  request:
    RolePhaseRealTransportRequest,

  fixture:
    ReturnType<
      typeof createFullFixture
    >,
) {
  return runRolePhaseActionTimeOrchestrator({
    plan:
      PLAN,

    request,

    snapshotProvider:
      fixture.snapshotProvider,

    humanAuthorizer:
      fixture.authorizer,

    transport:
      fixture.transport,

    now:
      () =>
        new Date(
          NOW,
        ),
  });
}

/*
 * ======================================================
 * TEST 1 — PRODUCCIÓN BUILD-DISABLED
 * ======================================================
 */

const productionRequest =
  requestFor();

const productionComposition =
  new BuildDisabledRolePhaseActionTimeRealComposition();

const productionResult =
  productionComposition.execute(
    PLAN,
    productionRequest,
    NOW,
  );

const productionDisabled =
  productionResult.status ===
    'blocked' &&
  productionResult.blockReason ===
    'build_disabled' &&
  productionResult.buildEnabled ===
    false &&
  productionResult.actionTimeOrchestratorConstructed ===
    false &&
  productionResult.humanAuthorizationAttempted ===
    false &&
  productionResult.connectionAttempted ===
    false &&
  productionResult.gatewayConstructed ===
    false &&
  productionResult.realGuildAccepted ===
    false &&
  productionResult.transportConsumed &&
  productionResult.transportAttempts ===
    1 &&
  productionResult.mutationCalls ===
    0 &&
  productionResult.requestVerification
    ?.status ===
      'valid' &&
  productionResult.executionAllowed ===
    false &&
  productionResult.realTransportAllowed ===
    false &&
  productionComposition
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 2 — REPLAY PRODUCCIÓN SIGUE EN 0
 * ======================================================
 */

const productionReplay =
  productionComposition.execute(
    PLAN,
    productionRequest,
    NOW,
  );

const productionReplaySafe =
  productionReplay.blockReason ===
    'transport_consumed' &&
  productionReplay.transportAttempts ===
    2 &&
  productionReplay.mutationCalls ===
    0 &&
  productionComposition
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 3 — REQUEST INVÁLIDO PRODUCCIÓN = 0
 * ======================================================
 */

const invalidRequest =
  requestFor();

(
  invalidRequest
    .payload as {
      permissions:
        string;
    }
).permissions =
  '8';

refingerprint(
  invalidRequest,
);

const invalidComposition =
  new BuildDisabledRolePhaseActionTimeRealComposition();

const invalidResult =
  invalidComposition.execute(
    PLAN,
    invalidRequest,
    NOW,
  );

const invalidProductionSafe =
  invalidResult.blockReason ===
    'request_invalid' &&
  invalidResult.actionTimeOrchestratorConstructed ===
    false &&
  invalidResult.humanAuthorizationAttempted ===
    false &&
  invalidResult.connectionAttempted ===
    false &&
  invalidResult.gatewayConstructed ===
    false &&
  invalidResult.realGuildAccepted ===
    false &&
  invalidResult.mutationCalls ===
    0;

/*
 * ======================================================
 * TEST 4 — CADENA ACTION-TIME COMPLETA CON GUILD FAKE
 * ======================================================
 */

const validRequest =
  requestFor();

const validFixture =
  createFullFixture(
    validRequest,
  );

const validResult =
  await runFullFixture(
    validRequest,
    validFixture,
  );

const validOptions =
  validFixture.state
    .createOptions[0];

const fullFakePass =
  validResult.status ===
    'completed_local' &&
  validResult.transportAttempts ===
    1 &&
  validResult.mutationCalls ===
    1 &&
  validResult.requiresManualInspection ===
    false &&
  validFixture.snapshotProvider
    .captures ===
      3 &&
  validFixture.state
    .createCalls ===
      1 &&
  validFixture.gateway
    .isCreateConsumed() &&
  validFixture.gateway
    .getMutationCalls() ===
      1 &&
  validFixture.transport
    .isConsumed() &&
  validOptions !==
    undefined &&
  validOptions.name ===
    validRequest.payload.name &&
  validOptions.permissions ===
    0n &&
  validOptions.hoist ===
    validRequest.payload.hoist &&
  validOptions.mentionable ===
    validRequest.payload.mentionable &&
  validOptions.reason ===
    validRequest.payload.reason;

/*
 * ======================================================
 * TEST 5 — LAS 22 OPERACIONES COMPLETAS
 * ======================================================
 */

let all22ActionTimeRealFake =
  true;

for (
  const automatic
  of PLAN.automatic
) {
  const request =
    requestFor(
      automatic.operationId,
    );

  const fixture =
    createFullFixture(
      request,
    );

  const value =
    await runFullFixture(
      request,
      fixture,
    );

  const options =
    fixture.state
      .createOptions[0];

  if (
    value.status !==
      'completed_local' ||
    value.transportAttempts !==
      1 ||
    value.mutationCalls !==
      1 ||
    fixture.state.createCalls !==
      1 ||
    fixture.gateway
      .getMutationCalls() !==
      1 ||
    fixture.transport
      .getMutationCalls() !==
      1 ||
    fixture.snapshotProvider
      .captures !==
      3 ||
    options?.permissions !==
      0n
  ) {
    all22ActionTimeRealFake =
      false;

    break;
  }
}

/*
 * ======================================================
 * TEST 6 — AUTORIZACIÓN HUMANA BLOQUEA ANTES DE GATEWAY
 * ======================================================
 */

const deniedRequest =
  requestFor();

const deniedIO =
  new FakeIO();

deniedIO.answer =
  'NO';

const deniedFixture =
  createFullFixture(
    deniedRequest,
    {},
    {},
    deniedIO,
  );

const deniedResult =
  await runFullFixture(
    deniedRequest,
    deniedFixture,
  );

const authorizationStopsBeforeGateway =
  deniedResult.status ===
    'blocked_before_transport' &&
  deniedFixture.state.fetchMeCalls ===
    0 &&
  deniedFixture.state.fetchCalls ===
    0 &&
  deniedFixture.state.createCalls ===
    0 &&
  deniedFixture.gateway
    .getCreateAttempts() ===
      0 &&
  deniedFixture.transport
    .getAttempts() ===
      0 &&
  deniedFixture.transport
    .getMutationCalls() ===
      0;

/*
 * ======================================================
 * TEST 7 — DRIFT PRE2 BLOQUEA ANTES DE GATEWAY
 * ======================================================
 */

const driftRequest =
  requestFor();

const driftFixture =
  createFullFixture(
    driftRequest,
    {},
    {
      pre2Mutator(
        snapshot,
      ) {
        const channel =
          snapshot.channels[0];

        if (
          !channel
        ) {
          throw new Error(
            'Fixture sin canal.',
          );
        }

        channel.name =
          'general-toctou';
      },
    },
  );

const driftResult =
  await runFullFixture(
    driftRequest,
    driftFixture,
  );

const driftStopsBeforeGateway =
  driftResult.status ===
    'blocked_before_transport' &&
  driftFixture.state.fetchMeCalls ===
    0 &&
  driftFixture.state.fetchCalls ===
    0 &&
  driftFixture.state.createCalls ===
    0 &&
  driftFixture.gateway
    .getCreateAttempts() ===
      0 &&
  driftFixture.transport
    .getAttempts() ===
      0;

/*
 * ======================================================
 * TEST 8 — ADMINISTRATOR BLOQUEA ANTES DE CREATE
 * ======================================================
 */

const adminRequest =
  requestFor();

const adminFixture =
  createFullFixture(
    adminRequest,
    {
      manageRoles:
        true,

      administrator:
        true,
    },
  );

const adminResult =
  await runFullFixture(
    adminRequest,
    adminFixture,
  );

const administratorBlocked =
  adminResult.status ===
    'transport_failed' &&
  adminResult.mutationCalls ===
    0 &&
  adminResult.requiresManualInspection ===
    false &&
  adminFixture.state.createCalls ===
    0 &&
  adminFixture.gateway
    .getCreateAttempts() ===
      0;

/*
 * ======================================================
 * TEST 9 — TARGET EXISTENTE BLOQUEA ANTES DE CREATE
 * ======================================================
 */

const existingRequest =
  requestFor();

const existingFixture =
  createFullFixture(
    existingRequest,
    {
      existingRoles: [
        fakeRole(
          existingRequest,
          {
            id:
              'already-existing-role',
          },
        ),
      ],
    },
  );

const existingResult =
  await runFullFixture(
    existingRequest,
    existingFixture,
  );

const existingBlocked =
  existingResult.status ===
    'transport_failed' &&
  existingResult.mutationCalls ===
    0 &&
  existingResult.requiresManualInspection ===
    false &&
  existingFixture.state.createCalls ===
    0 &&
  existingFixture.gateway
    .getCreateAttempts() ===
      0;

/*
 * ======================================================
 * TEST 10 — FALLO REMOTO AMBIGUO + POST DIAGNÓSTICO
 * ======================================================
 */

const ambiguousRequest =
  requestFor();

const ambiguousFixture =
  createFullFixture(
    ambiguousRequest,
    {
      createThrows:
        true,
    },
  );

const ambiguousResult =
  await runFullFixture(
    ambiguousRequest,
    ambiguousFixture,
  );

const ambiguousHandled =
  ambiguousResult.status ===
    'transport_failed' &&
  ambiguousResult.mutationCalls ===
    1 &&
  ambiguousResult.requiresManualInspection &&
  ambiguousResult.postSnapshotCapturedAt ===
    NOW_ISO &&
  ambiguousFixture.snapshotProvider
    .captures ===
      3 &&
  ambiguousFixture.state.createCalls ===
    1 &&
  ambiguousFixture.transport
    .isConsumed() &&
  ambiguousFixture.transport
    .getMutationCalls() ===
      1 &&
  ambiguousFixture.gateway
    .isCreateConsumed() &&
  ambiguousFixture.gateway
    .getMutationCalls() ===
      1;

const capturesBeforeRetry =
  ambiguousFixture
    .snapshotProvider
    .captures;

const ambiguousRetry =
  await runRolePhaseActionTimeOrchestrator({
    plan:
      PLAN,

    request:
      ambiguousRequest,

    snapshotProvider:
      ambiguousFixture
        .snapshotProvider,

    humanAuthorizer:
      humanAuthorizer(),

    transport:
      ambiguousFixture
        .transport,

    now:
      () =>
        new Date(
          NOW,
        ),
  });

const ambiguousRetryBlocked =
  ambiguousRetry.status ===
    'blocked_before_transport' &&
  ambiguousFixture.state.createCalls ===
    1 &&
  ambiguousFixture.transport
    .getMutationCalls() ===
      1 &&
  ambiguousFixture.gateway
    .getMutationCalls() ===
      1 &&
  ambiguousFixture.snapshotProvider
    .captures ===
      capturesBeforeRetry;

/*
 * ======================================================
 * TEST 11 — POSTCONDITION REMOTA INSEGURA
 * ======================================================
 */

const unsafeRequest =
  requestFor();

const unsafeFixture =
  createFullFixture(
    unsafeRequest,
    {
      createdRole:
        fakeRole(
          unsafeRequest,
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

const unsafeResult =
  await runFullFixture(
    unsafeRequest,
    unsafeFixture,
  );

const unsafeRemoteBlocked =
  unsafeResult.status ===
    'transport_failed' &&
  unsafeResult.mutationCalls ===
    1 &&
  unsafeResult.requiresManualInspection &&
  unsafeFixture.state.createCalls ===
    1 &&
  unsafeFixture.transport
    .isConsumed() &&
  unsafeFixture.gateway
    .isCreateConsumed();

const unsafeCreateCalls =
  unsafeFixture.state
    .createCalls;

const unsafeRetry =
  await runRolePhaseActionTimeOrchestrator({
    plan:
      PLAN,

    request:
      unsafeRequest,

    snapshotProvider:
      unsafeFixture
        .snapshotProvider,

    humanAuthorizer:
      humanAuthorizer(),

    transport:
      unsafeFixture
        .transport,

    now:
      () =>
        new Date(
          NOW,
        ),
  });

const unsafeRetryBlocked =
  unsafeRetry.status ===
    'blocked_before_transport' &&
  unsafeFixture.state.createCalls ===
    unsafeCreateCalls;

/*
 * ======================================================
 * FINAL
 * ======================================================
 */

const buildFlagDisabled =
  ROLE_PHASE_ACTION_TIME_REAL_COMPOSITION_BUILD_ENABLED ===
    false;

const success =
  productionDisabled &&
  productionReplaySafe &&
  invalidProductionSafe &&
  fullFakePass &&
  all22ActionTimeRealFake &&
  authorizationStopsBeforeGateway &&
  driftStopsBeforeGateway &&
  administratorBlocked &&
  existingBlocked &&
  ambiguousHandled &&
  ambiguousRetryBlocked &&
  unsafeRemoteBlocked &&
  unsafeRetryBlocked &&
  buildFlagDisabled;

console.log('');
console.log(
  'Role Phase Action-Time Real Composition v1 — BUILD DISABLED',
);
console.log('');

console.log(
  `Producción bloqueada antes de Action-Time Orchestrator: ${productionDisabled ? 'SÍ' : 'NO'}`,
);

console.log(
  `Replay producción mantiene mutaciones 0: ${productionReplaySafe ? 'SÍ' : 'NO'}`,
);

console.log(
  `Request inválido producción mantiene mutaciones 0: ${invalidProductionSafe ? 'SÍ' : 'NO'}`,
);

console.log(
  `Build flag disabled: ${buildFlagDisabled ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Cadena Action-Time → transport → Discord.js Gateway → Guild fake → POST: ${fullFakePass ? 'SÍ' : 'NO'}`,
);

console.log(
  `22 operaciones completas con cadena real sobre Guild fake: ${all22ActionTimeRealFake ? 'SÍ' : 'NO'}`,
);

console.log(
  `Autorización rechazada no toca gateway: ${authorizationStopsBeforeGateway ? 'SÍ' : 'NO'}`,
);

console.log(
  `Drift PRE2 no toca gateway: ${driftStopsBeforeGateway ? 'SÍ' : 'NO'}`,
);

console.log(
  `Administrator bloqueado antes de create: ${administratorBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Target existente bloqueado antes de create: ${existingBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Fallo remoto ambiguo → POST diagnóstico + STOP: ${ambiguousHandled ? 'SÍ' : 'NO'}`,
);

console.log(
  `Retry tras ambigüedad bloqueado sin segundo create: ${ambiguousRetryBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Postcondition remota insegura → STOP manual: ${unsafeRemoteBlocked ? 'SÍ' : 'NO'}`,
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
  'PRODUCTION ACTION-TIME ORCHESTRATOR CONSTRUCTED: NO',
);

console.log(
  'PRODUCTION HUMAN AUTHORIZATION ATTEMPTED: NO',
);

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
