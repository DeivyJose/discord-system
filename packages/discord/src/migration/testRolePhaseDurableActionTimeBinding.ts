import {
  mkdtemp,
  rm,
} from 'node:fs/promises';

import {
  tmpdir,
} from 'node:os';

import path from 'node:path';

import {
  readFile,
} from 'node:fs/promises';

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
  runRolePhaseDurableActionTimeBinding,
} from './rolePhaseDurableActionTimeBinding.js';

import type {
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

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

const secondAutomatic =
  PLAN.automatic[1];

if (
  !firstAutomatic ||
  !secondAutomatic
) {
  throw new Error(
    'Role Phase Plan requiere dos operaciones automáticas.',
  );
}

const FIRST_OPERATION_ID =
  firstAutomatic.operationId;

const SECOND_OPERATION_ID =
  secondAutomatic.operationId;

const NOW =
  new Date(
    '2026-11-30T21:00:00.000Z',
  );

const NOW_ISO =
  NOW.toISOString();

const NOW_MS =
  NOW.getTime();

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

function createdRoleSnapshot(
  request:
    RolePhaseRealTransportRequest,
): DiscordRoleSnapshot {
  return {
    id:
      `fake-${request.blueprintId}`,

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

function baseSnapshot(
  request:
    RolePhaseRealTransportRequest,
): DiscordGuildSnapshot {
  return {
    schemaVersion: 1,

    capturedAt:
      NOW_ISO,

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

class FakeRolePhaseGateway
implements RolePhaseRoleGateway {
  readonly guildId:
    string;

  createCalls =
    0;

  failBeforeCreate =
    false;

  failAfterCreate =
    false;

  constructor(
    private readonly request:
      RolePhaseRealTransportRequest,
  ) {
    this.guildId =
      request.guildId;
  }

  async canManageRoles():
    Promise<boolean> {
    return !this
      .failBeforeCreate;
  }

  async findRoleByName(
    _name:
      string,
  ): Promise<
    RolePhaseObservedRole |
    null
  > {
    return null;
  }

  async createRole(
    request:
      RolePhaseRealTransportRequest,
  ): Promise<
    RolePhaseObservedRole
  > {
    this.createCalls +=
      1;

    if (
      this.failAfterCreate
    ) {
      throw new Error(
        'Synthetic ambiguous create failure.',
      );
    }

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
}

interface SnapshotOverrides {
  driftPre2?: boolean;

  badPost?: boolean;
}

class FakeSnapshotProvider
implements RolePhaseActionTimeSnapshotProvider {
  captures =
    0;

  constructor(
    private readonly request:
      RolePhaseRealTransportRequest,

    private readonly gateway:
      FakeRolePhaseGateway,

    private readonly overrides:
      SnapshotOverrides =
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

    const snapshot =
      baseSnapshot(
        this.request,
      );

    if (
      index ===
        1 &&
      this.overrides
        .driftPre2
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
        'general-drifted';
    }

    if (
      index >=
        2 &&
      this.gateway
        .createCalls >
        0
    ) {
      snapshot.roles.push(
        createdRoleSnapshot(
          this.request,
        ),
      );

      if (
        this.overrides
          .badPost
      ) {
        snapshot.roles.push({
          ...baseRole(),

          id:
            'unexpected-role',

          name:
            'Unexpected Role',
        });
      }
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

  answer:
    string |
    null =
    null;

  reads =
    0;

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

function authorizer(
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

function fixture(
  request:
    RolePhaseRealTransportRequest,

  snapshotOverrides:
    SnapshotOverrides =
      {},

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

  const snapshots =
    new FakeSnapshotProvider(
      request,
      gateway,
      snapshotOverrides,
    );

  return {
    gateway,

    transport,

    snapshots,

    io,

    human:
      authorizer(
        io,
      ),
  };
}

async function runBinding(
  claimsDirectory:
    string,

  session:
    RolePhaseExecutionSessionView,

  request:
    RolePhaseRealTransportRequest,

  value:
    ReturnType<
      typeof fixture
    >,
) {
  return runRolePhaseDurableActionTimeBinding({
    claimsDirectory,

    session,

    plan:
      PLAN,

    request,

    snapshotProvider:
      value.snapshots,

    humanAuthorizer:
      value.human,

    transport:
      value.transport,

    claimNow:
      NOW,

    actionNow:
      () =>
        new Date(
          NOW,
        ),
  });
}

const directory =
  await mkdtemp(
    path.join(
      tmpdir(),
      'the-clock-role-phase-durable-action-time-',
    ),
  );

try {
  /*
   * ======================================================
   * TEST 1 — CAMINO COMPLETO
   * ======================================================
   */
  const validRequest =
    requestFor();

  const validSession =
    sessionFor(
      '000000000000000000000001',
    );

  const validFixture =
    fixture(
      validRequest,
    );

  const validResult =
    await runBinding(
      directory,
      validSession,
      validRequest,
      validFixture,
    );

  const validPass =
    validResult.status ===
      'completed_local' &&
    validResult.claimConsumed &&
    validResult.durableClaim
      .status ===
      'claimed' &&
    validResult.actionTimeResult
      ?.status ===
      'completed_local' &&
    validResult.transportAttempts ===
      1 &&
    validResult.mutationCalls ===
      1 &&
    !validResult
      .requiresManualInspection &&
    validFixture.gateway
      .createCalls ===
      1 &&
    validFixture.snapshots
      .captures ===
      3 &&
    validResult.executionAllowed ===
      false &&
    validResult.realTransportAllowed ===
      false;

  /*
   * ======================================================
   * TEST 2 — RESTART TRAS ÉXITO
   *
   * Transporte, gateway, snapshots y authorizer NUEVOS.
   * Debe bloquear antes de PRE1 por claim durable.
   * ======================================================
   */
  const replayFixture =
    fixture(
      validRequest,
    );

  const replayResult =
    await runBinding(
      directory,
      structuredClone(
        validSession,
      ),
      structuredClone(
        validRequest,
      ),
      replayFixture,
    );

  const replayAfterSuccessBlocked =
    replayResult.status ===
      'blocked_before_claim' &&
    replayResult.durableClaim
      .blockReason ===
      'already_claimed' &&
    replayFixture.snapshots
      .captures ===
      0 &&
    replayFixture.gateway
      .createCalls ===
      0 &&
    replayFixture.transport
      .getAttempts() ===
      0 &&
    replayFixture.transport
      .getMutationCalls() ===
      0;

  /*
   * ======================================================
   * TEST 3 — HUMANO RECHAZA DESPUÉS DEL CLAIM
   * ======================================================
   */
  const deniedRequest =
    requestFor();

  const deniedSession =
    sessionFor(
      '000000000000000000000002',
    );

  const deniedIO =
    new FakeIO();

  deniedIO.answer =
    'NO';

  const deniedFixture =
    fixture(
      deniedRequest,
      {},
      deniedIO,
    );

  const deniedResult =
    await runBinding(
      directory,
      deniedSession,
      deniedRequest,
      deniedFixture,
    );

  const denialConsumesClaim =
    deniedResult.status ===
      'blocked_after_claim' &&
    deniedResult.claimConsumed &&
    deniedResult.durableClaim
      .status ===
      'claimed' &&
    deniedResult.actionTimeResult
      ?.status ===
      'blocked_before_transport' &&
    deniedFixture.snapshots
      .captures ===
      1 &&
    deniedFixture.transport
      .getAttempts() ===
      0 &&
    deniedFixture.gateway
      .createCalls ===
      0;

  /*
   * Proceso nuevo, ahora con confirmación correcta.
   * Igual debe bloquear ANTES de PRE1.
   */
  const deniedReplayFixture =
    fixture(
      deniedRequest,
    );

  const deniedReplay =
    await runBinding(
      directory,
      structuredClone(
        deniedSession,
      ),
      structuredClone(
        deniedRequest,
      ),
      deniedReplayFixture,
    );

  const denialReplayBlocked =
    deniedReplay.status ===
      'blocked_before_claim' &&
    deniedReplayFixture
      .snapshots
      .captures ===
      0 &&
    deniedReplayFixture
      .transport
      .getAttempts() ===
      0;

  /*
   * ======================================================
   * TEST 4 — PRE2 DRIFT DESPUÉS DEL CLAIM
   * ======================================================
   */
  const driftRequest =
    requestFor();

  const driftSession =
    sessionFor(
      '000000000000000000000003',
    );

  const driftFixture =
    fixture(
      driftRequest,
      {
        driftPre2:
          true,
      },
    );

  const driftResult =
    await runBinding(
      directory,
      driftSession,
      driftRequest,
      driftFixture,
    );

  const driftConsumesClaim =
    driftResult.status ===
      'blocked_after_claim' &&
    driftResult.claimConsumed &&
    driftFixture.snapshots
      .captures ===
      2 &&
    driftFixture.transport
      .getAttempts() ===
      0 &&
    driftFixture.gateway
      .createCalls ===
      0;

  const driftReplayFixture =
    fixture(
      driftRequest,
    );

  const driftReplay =
    await runBinding(
      directory,
      structuredClone(
        driftSession,
      ),
      structuredClone(
        driftRequest,
      ),
      driftReplayFixture,
    );

  const driftReplayBlocked =
    driftReplay.status ===
      'blocked_before_claim' &&
    driftReplayFixture
      .snapshots
      .captures ===
      0;

  /*
   * ======================================================
   * TEST 5 — FALLO PRE-DISPATCH
   * ======================================================
   */
  const preDispatchRequest =
    requestFor();

  const preDispatchSession =
    sessionFor(
      '000000000000000000000004',
    );

  const preDispatchFixture =
    fixture(
      preDispatchRequest,
    );

  preDispatchFixture.gateway
    .failBeforeCreate =
    true;

  const preDispatchResult =
    await runBinding(
      directory,
      preDispatchSession,
      preDispatchRequest,
      preDispatchFixture,
    );

  const preDispatchConsumesClaim =
    preDispatchResult.status ===
      'transport_failed' &&
    preDispatchResult.claimConsumed &&
    preDispatchResult.mutationCalls ===
      0 &&
    !preDispatchResult
      .requiresManualInspection &&
    preDispatchFixture.gateway
      .createCalls ===
      0;

  /*
   * ======================================================
   * TEST 6 — FALLO AMBIGUO
   * ======================================================
   */
  const ambiguousRequest =
    requestFor();

  const ambiguousSession =
    sessionFor(
      '000000000000000000000005',
    );

  const ambiguousFixture =
    fixture(
      ambiguousRequest,
    );

  ambiguousFixture.gateway
    .failAfterCreate =
    true;

  const ambiguousResult =
    await runBinding(
      directory,
      ambiguousSession,
      ambiguousRequest,
      ambiguousFixture,
    );

  const ambiguousConsumesClaim =
    ambiguousResult.status ===
      'transport_failed' &&
    ambiguousResult.claimConsumed &&
    ambiguousResult.mutationCalls ===
      1 &&
    ambiguousResult
      .requiresManualInspection &&
    ambiguousFixture.gateway
      .createCalls ===
      1 &&
    ambiguousFixture.snapshots
      .captures ===
      3;

  /*
   * Incluso con transporte completamente nuevo,
   * el filesystem bloquea el retry.
   */
  const ambiguousReplayFixture =
    fixture(
      ambiguousRequest,
    );

  const ambiguousReplay =
    await runBinding(
      directory,
      structuredClone(
        ambiguousSession,
      ),
      structuredClone(
        ambiguousRequest,
      ),
      ambiguousReplayFixture,
    );

  const ambiguousReplayBlocked =
    ambiguousReplay.status ===
      'blocked_before_claim' &&
    ambiguousReplayFixture.gateway
      .createCalls ===
      0 &&
    ambiguousReplayFixture.snapshots
      .captures ===
      0 &&
    ambiguousReplayFixture.transport
      .getAttempts() ===
      0;

  /*
   * ======================================================
   * TEST 7 — POSTCONDITION FALLA
   * ======================================================
   */
  const postRequest =
    requestFor();

  const postSession =
    sessionFor(
      '000000000000000000000006',
    );

  const postFixture =
    fixture(
      postRequest,
      {
        badPost:
          true,
      },
    );

  const postResult =
    await runBinding(
      directory,
      postSession,
      postRequest,
      postFixture,
    );

  const postFailureConsumesClaim =
    postResult.status ===
      'postcondition_failed' &&
    postResult.claimConsumed &&
    postResult.mutationCalls ===
      1 &&
    postResult
      .requiresManualInspection;

  /*
   * ======================================================
   * TEST 8 — VALIDACIÓN DURABLE FALLA ANTES DE PRE1
   * ======================================================
   */
  const staleRequest =
    requestFor();

  const staleSession =
    sessionFor(
      '000000000000000000000007',
    );

  staleSession
    .source
    .snapshotCapturedAt =
    new Date(
      NOW_MS -
      30 * 60 * 1000 -
      1,
    ).toISOString();

  const staleFixture =
    fixture(
      staleRequest,
    );

  const staleResult =
    await runBinding(
      directory,
      staleSession,
      staleRequest,
      staleFixture,
    );

  const staleBlockedBeforePre1 =
    staleResult.status ===
      'blocked_before_claim' &&
    !staleResult
      .claimConsumed &&
    staleResult.durableClaim
      .blockReason ===
      'validation_failed' &&
    staleFixture.snapshots
      .captures ===
      0 &&
    staleFixture.transport
      .getAttempts() ===
      0;

  /*
   * ======================================================
   * TEST 9 — OTRA SESSION, MISMA OPERACIÓN, SÍ ES INDEPENDIENTE
   * ======================================================
   */
  const otherSessionRequest =
    requestFor();

  const otherSession =
    sessionFor(
      '000000000000000000000008',
    );

  const otherFixture =
    fixture(
      otherSessionRequest,
    );

  const otherResult =
    await runBinding(
      directory,
      otherSession,
      otherSessionRequest,
      otherFixture,
    );

  const separateSessionWorks =
    otherResult.status ===
      'completed_local';

  /*
   * ======================================================
   * TEST 10 — MISMA SESSION NO PUEDE CAMBIAR DE OPERACIÓN
   * ======================================================
   */
  const operationChangeRequest =
    requestFor(
      SECOND_OPERATION_ID,
    );

  const operationChangeFixture =
    fixture(
      operationChangeRequest,
    );

  const operationChange =
    await runBinding(
      directory,
      structuredClone(
        otherSession,
      ),
      operationChangeRequest,
      operationChangeFixture,
    );

  const operationChangeBlocked =
    operationChange.status ===
      'blocked_before_claim' &&
    operationChange.durableClaim
      .blockReason ===
      'already_claimed' &&
    operationChangeFixture.snapshots
      .captures ===
      0 &&
    operationChangeFixture.transport
      .getAttempts() ===
      0;

  /*
   * ======================================================
   * FINAL
   * ======================================================
   */
  const success =
    validPass &&
    replayAfterSuccessBlocked &&
    denialConsumesClaim &&
    denialReplayBlocked &&
    driftConsumesClaim &&
    driftReplayBlocked &&
    preDispatchConsumesClaim &&
    ambiguousConsumesClaim &&
    ambiguousReplayBlocked &&
    postFailureConsumesClaim &&
    staleBlockedBeforePre1 &&
    separateSessionWorks &&
    operationChangeBlocked;

  console.log('');
  console.log(
    'Role Phase Durable Action-Time Binding v1 — LOCAL/FAKE',
  );
  console.log('');

  console.log(
    `Claim → PRE1/AUTH/PRE2 → transport → POST: ${validPass ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Replay tras éxito bloqueado antes de PRE1: ${replayAfterSuccessBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Rechazo humano consume claim durable: ${denialConsumesClaim ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Restart tras rechazo no puede reautorizar: ${denialReplayBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Drift PRE2 consume claim sin tocar transport: ${driftConsumesClaim ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Restart tras drift bloqueado antes de PRE1: ${driftReplayBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Fallo pre-dispatch conserva mutationCalls=0 y consume claim: ${preDispatchConsumesClaim ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Fallo ambiguo consume claim + mutationCalls=1: ${ambiguousConsumesClaim ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Transporte nuevo no permite retry tras ambigüedad: ${ambiguousReplayBlocked ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `POST fallido conserva claim consumido: ${postFailureConsumesClaim ? 'SÍ' : 'NO'}`,
  );

  console.log('');

  console.log(
    `Session stale bloqueada antes de PRE1/claim: ${staleBlockedBeforePre1 ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Otra Session puede usar la misma operación independientemente: ${separateSessionWorks ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Misma Session no puede cambiar de operación: ${operationChangeBlocked ? 'SÍ' : 'NO'}`,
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
    'MUTACIONES DISCORD REALES: 0',
  );

  console.log(
    'CLAIM DELETE / UNCLAIM: NO',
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
