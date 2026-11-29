import {
  readFile,
} from 'node:fs/promises';

import path from 'node:path';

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
  createRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseObservedRole,
  RolePhaseRoleGateway,
} from './rolePhaseRoleGatewayTypes.js';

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

const BASE_NOW =
  '2026-11-29T01:00:00.000Z';

const NONCE =
  '0123456789abcdef01234567';

function requestFor(
  operationId =
    FIRST_OPERATION_ID,
): RolePhaseRealTransportRequest {
  return createRolePhaseRealTransportRequest(
    PLAN,
    operationId,
    new Date(
      BASE_NOW,
    ),
  );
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

function createdSnapshotRole(
  request:
    RolePhaseRealTransportRequest,

  id =
    `fake-${request.blueprintId}`,
): DiscordRoleSnapshot {
  return {
    id,

    name:
      request.payload.name,

    position:
      1,

    color:
      0,

    hexColor:
      '#000000',

    hoist:
      request.payload.hoist,

    mentionable:
      request.payload.mentionable,

    managed:
      false,

    permissions:
      [],
  };
}

function snapshot(
  request:
    RolePhaseRealTransportRequest,

  capturedAt:
    string,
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

function postSnapshot(
  request:
    RolePhaseRealTransportRequest,

  capturedAt:
    string,
): DiscordGuildSnapshot {
  const value =
    snapshot(
      request,
      capturedAt,
    );

  value.roles.push(
    createdSnapshotRole(
      request,
    ),
  );

  return value;
}

class SequenceSnapshotProvider
implements RolePhaseActionTimeSnapshotProvider {
  captures =
    0;

  constructor(
    private readonly values:
      DiscordGuildSnapshot[],

    private readonly throwAt:
      number |
      null =
      null,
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
      this.throwAt ===
        index
    ) {
      throw new Error(
        `Synthetic snapshot failure at ${index}.`,
      );
    }

    const value =
      this.values[
        Math.min(
          index,
          this.values.length -
            1,
        )
      ];

    if (
      !value
    ) {
      throw new Error(
        'Fake snapshot ausente.',
      );
    }

    return structuredClone(
      value,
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
  io:
    FakeIO,
) {
  return new SingleUseRolePhaseHumanAuthorizer({
    io,

    nonceFactory:
      () =>
        NONCE,

    now:
      () =>
        new Date(
          BASE_NOW,
        ),
  });
}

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

  createdRole:
    RolePhaseObservedRole;

  constructor(
    request:
      RolePhaseRealTransportRequest,
  ) {
    this.guildId =
      request.guildId;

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
    return (
      this.existingRole &&
      this.existingRole
        .name ===
        name
    )
      ? structuredClone(
          this.existingRole,
        )
      : null;
  }

  async createRole(
    _request:
      RolePhaseRealTransportRequest,
  ): Promise<
    RolePhaseObservedRole
  > {
    this.createCalls +=
      1;

    if (
      this.failCreate
    ) {
      throw new Error(
        'Synthetic ambiguous fake create failure.',
      );
    }

    return structuredClone(
      this.createdRole,
    );
  }
}

function setup(
  request:
    RolePhaseRealTransportRequest,

  provider:
    SequenceSnapshotProvider,

  io =
    new FakeIO(),
) {
  const gateway =
    new FakeRolePhaseGateway(
      request,
    );

  const transport =
    new SingleUseRolePhaseTransport(
      gateway,
      PLAN,
    );

  return {
    gateway,
    transport,
    provider,
    io,
    authorizer:
      humanAuthorizer(
        io,
      ),
  };
}

async function runFixture(
  request:
    RolePhaseRealTransportRequest,

  fixture:
    ReturnType<
      typeof setup
    >,
) {
  return runRolePhaseActionTimeOrchestrator({
    plan:
      PLAN,

    request,

    snapshotProvider:
      fixture.provider,

    humanAuthorizer:
      fixture.authorizer,

    transport:
      fixture.transport,

    now:
      () =>
        new Date(
          BASE_NOW,
        ),
  });
}

/*
 * ======================================================
 * TEST 1 — CAMINO LOCAL COMPLETO
 * ======================================================
 */

const validRequest =
  requestFor();

const validFixture =
  setup(
    validRequest,

    new SequenceSnapshotProvider([
      snapshot(
        validRequest,
        '2026-11-29T00:59:59.000Z',
      ),

      snapshot(
        validRequest,
        BASE_NOW,
      ),

      postSnapshot(
        validRequest,
        BASE_NOW,
      ),
    ]),
  );

const validResult =
  await runFixture(
    validRequest,
    validFixture,
  );

const validPass =
  validResult.status ===
    'completed_local' &&
  validResult.transportResult
    ?.actualId ===
      `fake-${validRequest.blueprintId}` &&
  validResult.transportAttempts ===
    1 &&
  validResult.mutationCalls ===
    1 &&
  validResult.requiresManualInspection ===
    false &&
  validResult.failure ===
    null &&
  validResult.executionAllowed ===
    false &&
  validResult.realTransportAllowed ===
    false &&
  validFixture.provider.captures ===
    3 &&
  validFixture.gateway.createCalls ===
    1;

/*
 * ======================================================
 * TEST 2 — AUTORIZACIÓN HUMANA BLOQUEA
 * ======================================================
 */

const deniedRequest =
  requestFor();

const deniedIO =
  new FakeIO();

deniedIO.answer =
  'NO';

const deniedFixture =
  setup(
    deniedRequest,

    new SequenceSnapshotProvider([
      snapshot(
        deniedRequest,
        BASE_NOW,
      ),
    ]),

    deniedIO,
  );

const deniedResult =
  await runFixture(
    deniedRequest,
    deniedFixture,
  );

const authorizationBlocked =
  deniedResult.status ===
    'blocked_before_transport' &&
  deniedFixture.gateway.createCalls ===
    0 &&
  deniedFixture.transport
    .getAttempts() ===
      0 &&
  deniedFixture.transport
    .getMutationCalls() ===
      0 &&
  deniedFixture.provider.captures ===
    1;

/*
 * ======================================================
 * TEST 3 — DRIFT PRE2 BLOQUEA
 * ======================================================
 */

const driftRequest =
  requestFor();

const driftPre2 =
  snapshot(
    driftRequest,
    BASE_NOW,
  );

const driftChannel =
  driftPre2.channels[0];

if (
  !driftChannel
) {
  throw new Error(
    'Fixture sin canal.',
  );
}

driftChannel.name =
  'general-drifted';

const driftFixture =
  setup(
    driftRequest,

    new SequenceSnapshotProvider([
      snapshot(
        driftRequest,
        BASE_NOW,
      ),

      driftPre2,
    ]),
  );

const driftResult =
  await runFixture(
    driftRequest,
    driftFixture,
  );

const pre2DriftBlocked =
  driftResult.status ===
    'blocked_before_transport' &&
  driftFixture.gateway.createCalls ===
    0 &&
  driftFixture.transport
    .getAttempts() ===
      0 &&
  driftFixture.transport
    .getMutationCalls() ===
      0 &&
  driftFixture.provider.captures ===
    2;

/*
 * ======================================================
 * TEST 4 — FALLO PRE-DISPATCH
 * ======================================================
 */

const preDispatchRequest =
  requestFor();

const preDispatchFixture =
  setup(
    preDispatchRequest,

    new SequenceSnapshotProvider([
      snapshot(
        preDispatchRequest,
        BASE_NOW,
      ),

      snapshot(
        preDispatchRequest,
        BASE_NOW,
      ),
    ]),
  );

preDispatchFixture.gateway
  .manageRoles =
    false;

const preDispatchResult =
  await runFixture(
    preDispatchRequest,
    preDispatchFixture,
  );

const preDispatchBlocked =
  preDispatchResult.status ===
    'transport_failed' &&
  preDispatchResult.mutationCalls ===
    0 &&
  preDispatchResult.requiresManualInspection ===
    false &&
  preDispatchFixture.gateway.createCalls ===
    0 &&
  preDispatchFixture.provider.captures ===
    2;

/*
 * ======================================================
 * TEST 5 — FALLO AMBIGUO DESPUÉS DE CREATE
 * ======================================================
 */

const ambiguousRequest =
  requestFor();

const ambiguousFixture =
  setup(
    ambiguousRequest,

    new SequenceSnapshotProvider([
      snapshot(
        ambiguousRequest,
        BASE_NOW,
      ),

      snapshot(
        ambiguousRequest,
        BASE_NOW,
      ),

      postSnapshot(
        ambiguousRequest,
        BASE_NOW,
      ),
    ]),
  );

ambiguousFixture.gateway
  .failCreate =
    true;

const ambiguousResult =
  await runFixture(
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
    BASE_NOW &&
  ambiguousFixture.gateway.createCalls ===
    1 &&
  ambiguousFixture.provider.captures ===
    3;

const ambiguousSecondResult =
  await runRolePhaseActionTimeOrchestrator({
    plan:
      PLAN,

    request:
      ambiguousRequest,

    snapshotProvider:
      ambiguousFixture.provider,

    humanAuthorizer:
      humanAuthorizer(
        new FakeIO(),
      ),

    transport:
      ambiguousFixture.transport,

    now:
      () =>
        new Date(
          BASE_NOW,
        ),
  });

const ambiguousRetryBlocked =
  ambiguousSecondResult.status ===
    'blocked_before_transport' &&
  ambiguousFixture.gateway.createCalls ===
    1 &&
  ambiguousFixture.transport
    .getMutationCalls() ===
      1;

/*
 * ======================================================
 * TEST 6 — POST NO SE PUEDE CAPTURAR
 * ======================================================
 */

const postFailureRequest =
  requestFor();

const postFailureFixture =
  setup(
    postFailureRequest,

    new SequenceSnapshotProvider(
      [
        snapshot(
          postFailureRequest,
          BASE_NOW,
        ),

        snapshot(
          postFailureRequest,
          BASE_NOW,
        ),
      ],

      2,
    ),
  );

const postFailureResult =
  await runFixture(
    postFailureRequest,
    postFailureFixture,
  );

const postCaptureFailureHandled =
  postFailureResult.status ===
    'postcondition_failed' &&
  postFailureResult.requiresManualInspection &&
  postFailureResult.mutationCalls ===
    1 &&
  postFailureFixture.gateway.createCalls ===
    1;

/*
 * ======================================================
 * TEST 7 — ADICIÓN EXTRA
 * ======================================================
 */

const extraRequest =
  requestFor();

const extraPost =
  postSnapshot(
    extraRequest,
    BASE_NOW,
  );

extraPost.roles.push({
  ...baseRole(),

  id:
    'unexpected-extra-role',

  name:
    'Unexpected Extra',
});

const extraFixture =
  setup(
    extraRequest,

    new SequenceSnapshotProvider([
      snapshot(
        extraRequest,
        BASE_NOW,
      ),

      snapshot(
        extraRequest,
        BASE_NOW,
      ),

      extraPost,
    ]),
  );

const extraResult =
  await runFixture(
    extraRequest,
    extraFixture,
  );

const extraAdditionBlocked =
  extraResult.status ===
    'postcondition_failed' &&
  extraResult.requiresManualInspection;

/*
 * ======================================================
 * TEST 8 — ROLE PREEXISTENTE ELIMINADO
 * ======================================================
 */

const removalRequest =
  requestFor();

const removalPre =
  snapshot(
    removalRequest,
    BASE_NOW,
  );

removalPre.roles.push({
  ...baseRole(),

  id:
    'preexisting-role',

  name:
    'Preexisting',
});

const removalPost =
  postSnapshot(
    removalRequest,
    BASE_NOW,
  );

const removalFixture =
  setup(
    removalRequest,

    new SequenceSnapshotProvider([
      removalPre,
      removalPre,
      removalPost,
    ]),
  );

const removalResult =
  await runFixture(
    removalRequest,
    removalFixture,
  );

const removalBlocked =
  removalResult.status ===
    'postcondition_failed';

/*
 * ======================================================
 * TEST 9 — ROLE PREEXISTENTE CAMBIA
 * ======================================================
 */

const changedRequest =
  requestFor();

const changedPre =
  snapshot(
    changedRequest,
    BASE_NOW,
  );

changedPre.roles.push({
  ...baseRole(),

  id:
    'stable-role',

  name:
    'Stable Role',
});

const changedPost =
  structuredClone(
    changedPre,
  );

changedPost.roles.push(
  createdSnapshotRole(
    changedRequest,
  ),
);

const stableRolePost =
  changedPost.roles.find(
    role =>
      role.id ===
        'stable-role',
  );

if (
  !stableRolePost
) {
  throw new Error(
    'Fixture stable-role ausente.',
  );
}

stableRolePost.name =
  'Changed Concurrently';

const changedFixture =
  setup(
    changedRequest,

    new SequenceSnapshotProvider([
      changedPre,
      changedPre,
      changedPost,
    ]),
  );

const changedResult =
  await runFixture(
    changedRequest,
    changedFixture,
  );

const existingRoleChangeBlocked =
  changedResult.status ===
    'postcondition_failed';

/*
 * ======================================================
 * TEST 10 — CHANNEL CAMBIA
 * ======================================================
 */

const channelRequest =
  requestFor();

const channelPost =
  postSnapshot(
    channelRequest,
    BASE_NOW,
  );

const channel =
  channelPost.channels[0];

if (
  !channel
) {
  throw new Error(
    'Fixture channel ausente.',
  );
}

channel.name =
  'general-unexpected';

const channelFixture =
  setup(
    channelRequest,

    new SequenceSnapshotProvider([
      snapshot(
        channelRequest,
        BASE_NOW,
      ),

      snapshot(
        channelRequest,
        BASE_NOW,
      ),

      channelPost,
    ]),
  );

const channelResult =
  await runFixture(
    channelRequest,
    channelFixture,
  );

const channelChangeBlocked =
  channelResult.status ===
    'postcondition_failed';

/*
 * ======================================================
 * TEST 11 — TARGET DUPLICADO EN POST
 * ======================================================
 */

const duplicateRequest =
  requestFor();

const duplicatePost =
  postSnapshot(
    duplicateRequest,
    BASE_NOW,
  );

duplicatePost.roles.push(
  createdSnapshotRole(
    duplicateRequest,
    'duplicate-target',
  ),
);

const duplicateFixture =
  setup(
    duplicateRequest,

    new SequenceSnapshotProvider([
      snapshot(
        duplicateRequest,
        BASE_NOW,
      ),

      snapshot(
        duplicateRequest,
        BASE_NOW,
      ),

      duplicatePost,
    ]),
  );

const duplicateResult =
  await runFixture(
    duplicateRequest,
    duplicateFixture,
  );

const duplicateTargetBlocked =
  duplicateResult.status ===
    'postcondition_failed';

/*
 * ======================================================
 * TEST 12 — POST ANTERIOR A PRE2
 * ======================================================
 */

const temporalRequest =
  requestFor();

const temporalFixture =
  setup(
    temporalRequest,

    new SequenceSnapshotProvider([
      snapshot(
        temporalRequest,
        '2026-11-29T00:59:58.000Z',
      ),

      snapshot(
        temporalRequest,
        BASE_NOW,
      ),

      postSnapshot(
        temporalRequest,
        '2026-11-29T00:59:59.000Z',
      ),
    ]),
  );

const temporalResult =
  await runFixture(
    temporalRequest,
    temporalFixture,
  );

const temporalBlocked =
  temporalResult.status ===
    'postcondition_failed';

/*
 * ======================================================
 * TEST 13 — 22 OPERACIONES LOCAL/Fake
 * ======================================================
 */

let all22Complete =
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
    setup(
      request,

      new SequenceSnapshotProvider([
        snapshot(
          request,
          BASE_NOW,
        ),

        snapshot(
          request,
          BASE_NOW,
        ),

        postSnapshot(
          request,
          BASE_NOW,
        ),
      ]),
    );

  const value =
    await runFixture(
      request,
      fixture,
    );

  if (
    value.status !==
      'completed_local' ||
    value.transportAttempts !==
      1 ||
    value.mutationCalls !==
      1 ||
    fixture.gateway.createCalls !==
      1 ||
    fixture.provider.captures !==
      3
  ) {
    all22Complete =
      false;

    break;
  }
}

/*
 * ======================================================
 * FINAL
 * ======================================================
 */

const success =
  validPass &&
  authorizationBlocked &&
  pre2DriftBlocked &&
  preDispatchBlocked &&
  ambiguousHandled &&
  ambiguousRetryBlocked &&
  postCaptureFailureHandled &&
  extraAdditionBlocked &&
  removalBlocked &&
  existingRoleChangeBlocked &&
  channelChangeBlocked &&
  duplicateTargetBlocked &&
  temporalBlocked &&
  all22Complete;

console.log('');
console.log(
  'Role Phase Action-Time Orchestrator v1 — LOCAL/FAKE',
);
console.log('');

console.log(
  `Camino PRE1/AUTH/PRE2 → transport → POST: ${validPass ? 'SÍ' : 'NO'}`,
);

console.log(
  `Autorización bloqueada deja transport en 0: ${authorizationBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Drift PRE2 bloquea antes de transport: ${pre2DriftBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Fallo pre-dispatch mantiene mutationCalls=0: ${preDispatchBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Fallo ambiguo provoca POST diagnóstico + STOP: ${ambiguousHandled ? 'SÍ' : 'NO'}`,
);

console.log(
  `Retry tras fallo ambiguo bloqueado: ${ambiguousRetryBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Fallo capturando POST requiere inspección manual: ${postCaptureFailureHandled ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Adición extra bloqueada: ${extraAdditionBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Eliminación de rol preexistente bloqueada: ${removalBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Cambio de rol preexistente bloqueado: ${existingRoleChangeBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Cambio concurrente de canal bloqueado: ${channelChangeBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Target duplicado bloqueado: ${duplicateTargetBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `POST anterior a PRE2 bloqueado: ${temporalBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `22 operaciones completan individualmente en fake/local: ${all22Complete ? 'SÍ' : 'NO'}`,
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
