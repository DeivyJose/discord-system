import {
  readFile,
} from 'node:fs/promises';

import path from 'node:path';

import type {
  DiscordGuildSnapshot,
  DiscordRoleSnapshot,
} from '../inspector/types.js';

import {
  normalizeDiscordStructureSnapshot,
} from './liveDrift.js';

import {
  buildRolePhaseActionTimeChallenge,
  ROLE_PHASE_ACTION_TIME_CHALLENGE_TTL_MS,
  ROLE_PHASE_MAX_SNAPSHOT_AGE_MS,
  runRolePhaseActionTimeAuthorization,
  SingleUseRolePhaseHumanAuthorizer,
} from './rolePhaseActionTimeAuthorization.js';

import type {
  RolePhaseActionTimeAuthorizationContext,
  RolePhaseActionTimeAuthorizationIO,
} from './rolePhaseActionTimeAuthorizationTypes.js';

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

const BASE_PLAN =
  await readJson<
    RolePhasePlan
  >(
    '.data',
    'role-phase-plan',
    'latest.json',
  );

const automatic =
  BASE_PLAN.automatic[0];

if (
  !automatic
) {
  throw new Error(
    'Role Phase Plan sin payload automático.',
  );
}

const AUTOMATIC_OPERATION_ID =
  automatic.operationId;

const NONCE =
  '0123456789abcdef01234567';

const BASE_NOW =
  '2026-11-28T23:00:00.000Z';

function isoOffset(
  base:
    string,

  deltaMs:
    number,
): string {
  return new Date(
    new Date(
      base,
    ).getTime() +
    deltaMs,
  ).toISOString();
}

function role(
  overrides: {
    id?: string;

    name?: string;
  } = {},
): DiscordRoleSnapshot {
  return {
    id:
      overrides.id ??
      'role-everyone',

    name:
      overrides.name ??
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

function snapshot(
  guildId:
    string,

  capturedAt:
    string,
): DiscordGuildSnapshot {
  return {
    schemaVersion: 1,

    capturedAt,

    guild: {
      id:
        guildId,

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
      role(),
    ],
  };
}

class SequenceSnapshotProvider {
  captures =
    0;

  constructor(
    private readonly snapshots:
      DiscordGuildSnapshot[],

    private readonly beforeCapture?:
      (
        index:
          number,
      ) => void,
  ) {}

  async capture():
    Promise<
      DiscordGuildSnapshot
    > {
    const index =
      this.captures;

    this.beforeCapture?.(
      index,
    );

    const value =
      this.snapshots[
        Math.min(
          index,
          this.snapshots.length -
            1,
        )
      ];

    this.captures +=
      1;

    if (
      !value
    ) {
      throw new Error(
        'Snapshot fake ausente.',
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

  answerTransform:
    (
      phrase:
        string,
    ) => string =
      phrase =>
        phrase;

  onRead:
    (() => void) |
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

    this.onRead?.();

    if (
      this.answer !==
        null
    ) {
      return this.answer;
    }

    const phrase =
      this.writes[
        this.writes.length -
          1
      ]?.trim() ??
      '';

    return this.answerTransform(
      phrase,
    );
  }
}

function mutableClock(
  initial:
    string,
) {
  let current =
    new Date(
      initial,
    );

  return {
    now:
      () =>
        new Date(
          current,
        ),

    set(
      value:
        string,
    ) {
      current =
        new Date(
          value,
        );
    },

    advance(
      ms:
        number,
    ) {
      current =
        new Date(
          current.getTime() +
          ms,
        );
    },
  };
}

function requestFor(
  plan:
    RolePhasePlan,
): RolePhaseRealTransportRequest {
  return createRolePhaseRealTransportRequest(
    plan,
    AUTOMATIC_OPERATION_ID,
    new Date(
      BASE_NOW,
    ),
  );
}

function authorizer(
  io:
    FakeIO,

  now:
    () => Date,
) {
  return new SingleUseRolePhaseHumanAuthorizer({
    io,

    nonceFactory:
      () =>
        NONCE,

    now,
  });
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
 * TEST 1 — EXACT CONFIRMATION + PRE1/PRE2
 * ======================================================
 */

const validPlan =
  structuredClone(
    BASE_PLAN,
  );

const validRequest =
  requestFor(
    validPlan,
  );

const validClock =
  mutableClock(
    BASE_NOW,
  );

const validIO =
  new FakeIO();

const validProvider =
  new SequenceSnapshotProvider([
    snapshot(
      validRequest.guildId,
      isoOffset(
        BASE_NOW,
        -1000,
      ),
    ),

    snapshot(
      validRequest.guildId,
      BASE_NOW,
    ),
  ]);

const validAuth =
  authorizer(
    validIO,
    validClock.now,
  );

const validResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      validPlan,

    request:
      validRequest,

    snapshotProvider:
      validProvider,

    humanAuthorizer:
      validAuth,

    now:
      validClock.now,
  });

const validPass =
  validResult.status ===
    'authorized_local' &&
  validResult.authorized &&
  validResult.executionAllowed ===
    false &&
  validResult.realTransportAllowed ===
    false &&
  validResult.transportCalls ===
    0 &&
  validResult.mutationCalls ===
    0 &&
  validProvider.captures ===
    2 &&
  validAuth.isConsumed() &&
  validAuth.getAttempts() ===
    1 &&
  validIO.reads ===
    1;

/*
 * ======================================================
 * TEST 2 — WRONG PHRASE
 * ======================================================
 */

const wrongPhrasePlan =
  structuredClone(
    BASE_PLAN,
  );

const wrongPhraseRequest =
  requestFor(
    wrongPhrasePlan,
  );

const wrongPhraseClock =
  mutableClock(
    BASE_NOW,
  );

const wrongPhraseIO =
  new FakeIO();

wrongPhraseIO.answer =
  'NO';

const wrongPhraseAuth =
  authorizer(
    wrongPhraseIO,
    wrongPhraseClock.now,
  );

const wrongPhraseProvider =
  new SequenceSnapshotProvider([
    snapshot(
      wrongPhraseRequest.guildId,
      BASE_NOW,
    ),
  ]);

const wrongPhraseResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      wrongPhrasePlan,

    request:
      wrongPhraseRequest,

    snapshotProvider:
      wrongPhraseProvider,

    humanAuthorizer:
      wrongPhraseAuth,

    now:
      wrongPhraseClock.now,
  });

const wrongPhraseBlocked =
  wrongPhraseResult.status ===
    'blocked' &&
  wrongPhraseResult.failureStage ===
    'human_authorization' &&
  wrongPhraseProvider.captures ===
    1 &&
  wrongPhraseResult.mutationCalls ===
    0;

/*
 * ======================================================
 * TEST 3 — WRONG NONCE IN ANSWER
 * ======================================================
 */

const wrongNoncePlan =
  structuredClone(
    BASE_PLAN,
  );

const wrongNonceRequest =
  requestFor(
    wrongNoncePlan,
  );

const wrongNonceClock =
  mutableClock(
    BASE_NOW,
  );

const wrongNonceIO =
  new FakeIO();

wrongNonceIO.answerTransform =
  phrase => {
    const parts =
      phrase.split(
        ' ',
      );

    parts[
      parts.length -
        1
    ] =
      'ffffffffffffffffffffffff';

    return parts.join(
      ' ',
    );
  };

const wrongNonceProvider =
  new SequenceSnapshotProvider([
    snapshot(
      wrongNonceRequest.guildId,
      BASE_NOW,
    ),
  ]);

const wrongNonceResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      wrongNoncePlan,

    request:
      wrongNonceRequest,

    snapshotProvider:
      wrongNonceProvider,

    humanAuthorizer:
      authorizer(
        wrongNonceIO,
        wrongNonceClock.now,
      ),

    now:
      wrongNonceClock.now,
  });

const wrongNonceBlocked =
  wrongNonceResult.status ===
    'blocked' &&
  wrongNonceResult.failureStage ===
    'human_authorization' &&
  wrongNonceProvider.captures ===
    1;

/*
 * ======================================================
 * TEST 4 — AUTHORIZATION SINGLE USE / REPLAY
 * ======================================================
 */

const replayPlan =
  structuredClone(
    BASE_PLAN,
  );

const replayRequest =
  requestFor(
    replayPlan,
  );

const replaySnapshot =
  snapshot(
    replayRequest.guildId,
    BASE_NOW,
  );

const replayNormalized =
  normalizeDiscordStructureSnapshot(
    replaySnapshot,
  );

const replayContext:
  RolePhaseActionTimeAuthorizationContext = {
  schemaVersion: 1,

  guildId:
    replayRequest.guildId,

  operationId:
    replayRequest.operationId,

  blueprintId:
    replayRequest.blueprintId,

  requestFingerprint:
    replayRequest.requestFingerprint,

  rolePhasePlanFingerprint:
    replayPlan.planFingerprint,

  pre1CapturedAt:
    replaySnapshot.capturedAt,

  pre1StructureFingerprint:
    replayNormalized
      .structureFingerprint,

  executionAllowed:
    false,
};

const replayClock =
  mutableClock(
    BASE_NOW,
  );

const replayIO =
  new FakeIO();

const replayAuthorizer =
  authorizer(
    replayIO,
    replayClock.now,
  );

const replayFirst =
  await replayAuthorizer
    .authorize(
      replayContext,
    );

const replaySecond =
  await replayAuthorizer
    .authorize(
      replayContext,
    );

const replayBlocked =
  replayFirst?.authorized ===
    true &&
  replaySecond ===
    null &&
  replayAuthorizer.getAttempts() ===
    1 &&
  replayIO.reads ===
    1;

/*
 * ======================================================
 * TEST 5 — CHALLENGE EXPIRED DURING HUMAN INPUT
 * ======================================================
 */

const expiredPlan =
  structuredClone(
    BASE_PLAN,
  );

const expiredRequest =
  requestFor(
    expiredPlan,
  );

const expiredClock =
  mutableClock(
    BASE_NOW,
  );

const expiredIO =
  new FakeIO();

expiredIO.onRead =
  () =>
    expiredClock.advance(
      ROLE_PHASE_ACTION_TIME_CHALLENGE_TTL_MS,
    );

const expiredProvider =
  new SequenceSnapshotProvider([
    snapshot(
      expiredRequest.guildId,
      BASE_NOW,
    ),
  ]);

const expiredResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      expiredPlan,

    request:
      expiredRequest,

    snapshotProvider:
      expiredProvider,

    humanAuthorizer:
      authorizer(
        expiredIO,
        expiredClock.now,
      ),

    now:
      expiredClock.now,
  });

const expiredBlocked =
  expiredResult.status ===
    'blocked' &&
  expiredResult.failureStage ===
    'human_authorization' &&
  expiredProvider.captures ===
    1;

/*
 * ======================================================
 * TEST 6 — PRE1 STALE > 30 MIN
 * ======================================================
 */

const stalePre1Plan =
  structuredClone(
    BASE_PLAN,
  );

const stalePre1Request =
  requestFor(
    stalePre1Plan,
  );

const stalePre1Clock =
  mutableClock(
    BASE_NOW,
  );

const stalePre1Provider =
  new SequenceSnapshotProvider([
    snapshot(
      stalePre1Request.guildId,
      isoOffset(
        BASE_NOW,
        -ROLE_PHASE_MAX_SNAPSHOT_AGE_MS -
          1,
      ),
    ),
  ]);

const stalePre1Auth =
  authorizer(
    new FakeIO(),
    stalePre1Clock.now,
  );

const stalePre1Result =
  await runRolePhaseActionTimeAuthorization({
    plan:
      stalePre1Plan,

    request:
      stalePre1Request,

    snapshotProvider:
      stalePre1Provider,

    humanAuthorizer:
      stalePre1Auth,

    now:
      stalePre1Clock.now,
  });

const stalePre1Blocked =
  stalePre1Result.status ===
    'blocked' &&
  stalePre1Result.failureStage ===
    'pre1_snapshot' &&
  stalePre1Provider.captures ===
    1 &&
  stalePre1Auth.getAttempts() ===
    0;

/*
 * ======================================================
 * TEST 7 — PRE2 STALE SIN EXPIRAR CHALLENGE
 * ======================================================
 */

const stalePre2Plan =
  structuredClone(
    BASE_PLAN,
  );

const stalePre2Request =
  requestFor(
    stalePre2Plan,
  );

const stalePre2Clock =
  mutableClock(
    BASE_NOW,
  );

const stalePre2IO =
  new FakeIO();

stalePre2IO.onRead =
  () =>
    stalePre2Clock.advance(
      2000,
    );

const almostStale =
  isoOffset(
    BASE_NOW,
    -ROLE_PHASE_MAX_SNAPSHOT_AGE_MS +
      1000,
  );

const stalePre2Provider =
  new SequenceSnapshotProvider([
    snapshot(
      stalePre2Request.guildId,
      almostStale,
    ),

    snapshot(
      stalePre2Request.guildId,
      almostStale,
    ),
  ]);

const stalePre2Result =
  await runRolePhaseActionTimeAuthorization({
    plan:
      stalePre2Plan,

    request:
      stalePre2Request,

    snapshotProvider:
      stalePre2Provider,

    humanAuthorizer:
      authorizer(
        stalePre2IO,
        stalePre2Clock.now,
      ),

    now:
      stalePre2Clock.now,
  });

const stalePre2Blocked =
  stalePre2Result.status ===
    'blocked' &&
  stalePre2Result.failureStage ===
    'post_authorization_guard' &&
  stalePre2Provider.captures ===
    2;

/*
 * ======================================================
 * TEST 8 — PRE2 ANTERIOR A PRE1
 * ======================================================
 */

const olderPlan =
  structuredClone(
    BASE_PLAN,
  );

const olderRequest =
  requestFor(
    olderPlan,
  );

const olderClock =
  mutableClock(
    BASE_NOW,
  );

const olderProvider =
  new SequenceSnapshotProvider([
    snapshot(
      olderRequest.guildId,
      BASE_NOW,
    ),

    snapshot(
      olderRequest.guildId,
      isoOffset(
        BASE_NOW,
        -1000,
      ),
    ),
  ]);

const olderResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      olderPlan,

    request:
      olderRequest,

    snapshotProvider:
      olderProvider,

    humanAuthorizer:
      authorizer(
        new FakeIO(),
        olderClock.now,
      ),

    now:
      olderClock.now,
  });

const olderBlocked =
  olderResult.status ===
    'blocked' &&
  olderResult.failureStage ===
    'post_authorization_guard';

/*
 * ======================================================
 * TEST 9 — WRONG GUILD
 * ======================================================
 */

const wrongGuildPlan =
  structuredClone(
    BASE_PLAN,
  );

const wrongGuildRequest =
  requestFor(
    wrongGuildPlan,
  );

const wrongGuildClock =
  mutableClock(
    BASE_NOW,
  );

const wrongGuildProvider =
  new SequenceSnapshotProvider([
    snapshot(
      'different-guild',
      BASE_NOW,
    ),
  ]);

const wrongGuildAuth =
  authorizer(
    new FakeIO(),
    wrongGuildClock.now,
  );

const wrongGuildResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      wrongGuildPlan,

    request:
      wrongGuildRequest,

    snapshotProvider:
      wrongGuildProvider,

    humanAuthorizer:
      wrongGuildAuth,

    now:
      wrongGuildClock.now,
  });

const wrongGuildBlocked =
  wrongGuildResult.status ===
    'blocked' &&
  wrongGuildResult.failureStage ===
    'pre1_snapshot' &&
  wrongGuildAuth.getAttempts() ===
    0;

/*
 * ======================================================
 * TEST 10 — REQUEST CAMBIA ENTRE PRE1 Y PRE2
 * ======================================================
 */

const requestChangePlan =
  structuredClone(
    BASE_PLAN,
  );

const requestChangeRequest =
  requestFor(
    requestChangePlan,
  );

const requestChangeClock =
  mutableClock(
    BASE_NOW,
  );

const requestChangeProvider =
  new SequenceSnapshotProvider(
    [
      snapshot(
        requestChangeRequest.guildId,
        BASE_NOW,
      ),

      snapshot(
        requestChangeRequest.guildId,
        BASE_NOW,
      ),
    ],

    index => {
      if (
        index ===
          1
      ) {
        (
          requestChangeRequest
            .payload as {
              permissions:
                string;
            }
        ).permissions =
          '8';

        refingerprint(
          requestChangeRequest,
        );
      }
    },
  );

const requestChangeResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      requestChangePlan,

    request:
      requestChangeRequest,

    snapshotProvider:
      requestChangeProvider,

    humanAuthorizer:
      authorizer(
        new FakeIO(),
        requestChangeClock.now,
      ),

    now:
      requestChangeClock.now,
  });

const requestChangeBlocked =
  requestChangeResult.status ===
    'blocked' &&
  requestChangeResult.failureStage ===
    'post_authorization_guard';

/*
 * ======================================================
 * TEST 11 — REQUEST FINGERPRINT CAMBIA
 * ======================================================
 */

const fingerprintPlan =
  structuredClone(
    BASE_PLAN,
  );

const fingerprintRequest =
  requestFor(
    fingerprintPlan,
  );

const fingerprintClock =
  mutableClock(
    BASE_NOW,
  );

const fingerprintProvider =
  new SequenceSnapshotProvider(
    [
      snapshot(
        fingerprintRequest.guildId,
        BASE_NOW,
      ),

      snapshot(
        fingerprintRequest.guildId,
        BASE_NOW,
      ),
    ],

    index => {
      if (
        index ===
          1
      ) {
        fingerprintRequest
          .requestFingerprint =
            '0'.repeat(
              64,
            );
      }
    },
  );

const fingerprintResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      fingerprintPlan,

    request:
      fingerprintRequest,

    snapshotProvider:
      fingerprintProvider,

    humanAuthorizer:
      authorizer(
        new FakeIO(),
        fingerprintClock.now,
      ),

    now:
      fingerprintClock.now,
  });

const fingerprintBlocked =
  fingerprintResult.status ===
    'blocked' &&
  fingerprintResult.failureStage ===
    'post_authorization_guard';

/*
 * ======================================================
 * TEST 12 — PLAN FINGERPRINT CAMBIA
 * ======================================================
 */

const planChangePlan =
  structuredClone(
    BASE_PLAN,
  );

const planChangeRequest =
  requestFor(
    planChangePlan,
  );

const planChangeClock =
  mutableClock(
    BASE_NOW,
  );

const planChangeProvider =
  new SequenceSnapshotProvider(
    [
      snapshot(
        planChangeRequest.guildId,
        BASE_NOW,
      ),

      snapshot(
        planChangeRequest.guildId,
        BASE_NOW,
      ),
    ],

    index => {
      if (
        index ===
          1
      ) {
        planChangePlan
          .planFingerprint =
            'f'.repeat(
              64,
            );
      }
    },
  );

const planChangeResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      planChangePlan,

    request:
      planChangeRequest,

    snapshotProvider:
      planChangeProvider,

    humanAuthorizer:
      authorizer(
        new FakeIO(),
        planChangeClock.now,
      ),

    now:
      planChangeClock.now,
  });

const planChangeBlocked =
  planChangeResult.status ===
    'blocked' &&
  planChangeResult.failureStage ===
    'post_authorization_guard';

/*
 * ======================================================
 * TEST 13 — TARGET APARECE EN PRE2
 * ======================================================
 */

const targetPlan =
  structuredClone(
    BASE_PLAN,
  );

const targetRequest =
  requestFor(
    targetPlan,
  );

const targetClock =
  mutableClock(
    BASE_NOW,
  );

const targetPre2 =
  snapshot(
    targetRequest.guildId,
    BASE_NOW,
  );

targetPre2.roles.push(
  role({
    id:
      'concurrent-target',

    name:
      targetRequest.payload.name,
  }),
);

const targetProvider =
  new SequenceSnapshotProvider([
    snapshot(
      targetRequest.guildId,
      BASE_NOW,
    ),

    targetPre2,
  ]);

const targetResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      targetPlan,

    request:
      targetRequest,

    snapshotProvider:
      targetProvider,

    humanAuthorizer:
      authorizer(
        new FakeIO(),
        targetClock.now,
      ),

    now:
      targetClock.now,
  });

const targetBlocked =
  targetResult.status ===
    'blocked' &&
  targetResult.failureStage ===
    'post_authorization_guard';

/*
 * ======================================================
 * TEST 14 — STRUCTURAL DRIFT
 * ======================================================
 */

const driftPlan =
  structuredClone(
    BASE_PLAN,
  );

const driftRequest =
  requestFor(
    driftPlan,
  );

const driftClock =
  mutableClock(
    BASE_NOW,
  );

const driftPre2 =
  snapshot(
    driftRequest.guildId,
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

const driftProvider =
  new SequenceSnapshotProvider([
    snapshot(
      driftRequest.guildId,
      BASE_NOW,
    ),

    driftPre2,
  ]);

const driftResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      driftPlan,

    request:
      driftRequest,

    snapshotProvider:
      driftProvider,

    humanAuthorizer:
      authorizer(
        new FakeIO(),
        driftClock.now,
      ),

    now:
      driftClock.now,
  });

const driftBlocked =
  driftResult.status ===
    'blocked' &&
  driftResult.failureStage ===
    'post_authorization_guard';

/*
 * ======================================================
 * TEST 15 — NON-TTY
 * ======================================================
 */

const ttyPlan =
  structuredClone(
    BASE_PLAN,
  );

const ttyRequest =
  requestFor(
    ttyPlan,
  );

const ttyClock =
  mutableClock(
    BASE_NOW,
  );

const ttyProvider =
  new SequenceSnapshotProvider([
    snapshot(
      ttyRequest.guildId,
      BASE_NOW,
    ),
  ]);

const ttyResult =
  await runRolePhaseActionTimeAuthorization({
    plan:
      ttyPlan,

    request:
      ttyRequest,

    snapshotProvider:
      ttyProvider,

    humanAuthorizer:
      authorizer(
        new FakeIO(
          false,
          true,
        ),
        ttyClock.now,
      ),

    now:
      ttyClock.now,
  });

const ttyBlocked =
  ttyResult.status ===
    'blocked' &&
  ttyResult.failureStage ===
    'human_authorization';

/*
 * ======================================================
 * TEST 16 — CHALLENGE BINDING EXPLÍCITO
 * ======================================================
 */

const challengePlan =
  structuredClone(
    BASE_PLAN,
  );

const challengeRequest =
  requestFor(
    challengePlan,
  );

const challengeSnapshot =
  snapshot(
    challengeRequest.guildId,
    BASE_NOW,
  );

const challengeNormalized =
  normalizeDiscordStructureSnapshot(
    challengeSnapshot,
  );

const challengeContext:
  RolePhaseActionTimeAuthorizationContext = {
  schemaVersion: 1,

  guildId:
    challengeRequest.guildId,

  operationId:
    challengeRequest.operationId,

  blueprintId:
    challengeRequest.blueprintId,

  requestFingerprint:
    challengeRequest.requestFingerprint,

  rolePhasePlanFingerprint:
    challengePlan.planFingerprint,

  pre1CapturedAt:
    challengeSnapshot.capturedAt,

  pre1StructureFingerprint:
    challengeNormalized
      .structureFingerprint,

  executionAllowed:
    false,
};

const challenge =
  buildRolePhaseActionTimeChallenge({
    context:
      challengeContext,

    issuedAt:
      new Date(
        BASE_NOW,
      ),

    nonce:
      NONCE,
  });

const challengeBound =
  challenge.phrase.includes(
    challengeRequest.operationId,
  ) &&
  challenge.phrase.includes(
    challengeRequest.blueprintId,
  ) &&
  challenge.phrase.includes(
    challengeRequest.requestFingerprint,
  ) &&
  challenge.phrase.includes(
    challengePlan.planFingerprint,
  ) &&
  challenge.phrase.endsWith(
    NONCE,
  ) &&
  new Date(
    challenge.expiresAt,
  ).getTime() -
  new Date(
    challenge.issuedAt,
  ).getTime() ===
    ROLE_PHASE_ACTION_TIME_CHALLENGE_TTL_MS;

/*
 * ======================================================
 * FINAL
 * ======================================================
 */

const success =
  validPass &&
  wrongPhraseBlocked &&
  wrongNonceBlocked &&
  replayBlocked &&
  expiredBlocked &&
  stalePre1Blocked &&
  stalePre2Blocked &&
  olderBlocked &&
  wrongGuildBlocked &&
  requestChangeBlocked &&
  fingerprintBlocked &&
  planChangeBlocked &&
  targetBlocked &&
  driftBlocked &&
  ttyBlocked &&
  challengeBound &&
  ROLE_PHASE_MAX_SNAPSHOT_AGE_MS ===
    30 * 60 * 1000 &&
  ROLE_PHASE_ACTION_TIME_CHALLENGE_TTL_MS ===
    120 * 1000;

console.log('');
console.log(
  'Role Phase Action-Time Authorization Contract v1',
);
console.log('');

console.log(
  `Confirmación exacta + PRE1/PRE2 autorizada localmente: ${validPass ? 'SÍ' : 'NO'}`,
);

console.log(
  `Frase incorrecta bloqueada: ${wrongPhraseBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Nonce incorrecto bloqueado: ${wrongNonceBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Replay de autorización bloqueado: ${replayBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Challenge expirado bloqueado: ${expiredBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `PRE1 stale >30m bloqueado: ${stalePre1Blocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `PRE2 stale >30m bloqueado: ${stalePre2Blocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `PRE2 anterior a PRE1 bloqueado: ${olderBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Guild incorrecto bloqueado: ${wrongGuildBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Request cambiado post-autorización bloqueado: ${requestChangeBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Request fingerprint cambiado bloqueado: ${fingerprintBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Plan fingerprint cambiado bloqueado: ${planChangeBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Target aparecido en PRE2 bloqueado: ${targetBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Drift estructural PRE2 bloqueado: ${driftBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Non-TTY bloqueado: ${ttyBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Challenge vincula fingerprints completos + nonce: ${challengeBound ? 'SÍ' : 'NO'}`,
);

console.log('');

console.log(
  `Snapshot freshness máximo 30 minutos: ${ROLE_PHASE_MAX_SNAPSHOT_AGE_MS === 30 * 60 * 1000 ? 'SÍ' : 'NO'}`,
);

console.log(
  `Challenge TTL máximo 120 segundos: ${ROLE_PHASE_ACTION_TIME_CHALLENGE_TTL_MS === 120 * 1000 ? 'SÍ' : 'NO'}`,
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
