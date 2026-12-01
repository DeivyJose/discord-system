import assert from 'node:assert/strict';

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

import type {
  RolePhaseActionTimeTransport,
} from './rolePhaseActionTimeOrchestratorTypes.js';

import {
  RolePhasePostAuthorizationAttemptTransport,
} from './rolePhasePostAuthorizationAttemptTransport.js';

import type {
  RolePhaseDurableRealRunAttemptClaimResult,
} from './rolePhaseDurableRealRunAttemptClaimTypes.js';

import type {
  RolePhaseDurableSingleOperationClaim,
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import type {
  RolePhaseLiveAuthorizationPackage,
} from './rolePhaseLiveAuthorizationPackageTypes.js';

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
  SingleUseRolePhaseTransportResult,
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

const OPERATION_ID =
  firstAutomatic.operationId;

const BASE_NOW =
  '2026-11-29T01:00:00.000Z';

const NONCE =
  '0123456789abcdef01234567';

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

function requestFor():
  RolePhaseRealTransportRequest {
  return createRolePhaseRealTransportRequest(
    PLAN,
    OPERATION_ID,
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
    schemaVersion:
      1,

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

    private readonly events:
      string[],
  ) {}

  async capture():
    Promise<
      DiscordGuildSnapshot
    > {
    const index =
      this.captures;

    this.captures +=
      1;

    this.events.push(
      `snapshot:${index}`,
    );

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

  constructor(
    private readonly events:
      string[],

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

    this.events.push(
      'human_read',
    );

    if (
      this.answer !==
        null
    ) {
      return this.answer;
    }

    return (
      this.writes[
        this.writes.length -
          1
      ]?.trim() ??
      ''
    );
  }
}

class FakeInnerTransport
implements RolePhaseActionTimeTransport {
  private consumed =
    false;

  private attempts =
    0;

  private mutationCalls =
    0;

  constructor(
    private readonly events:
      string[],
  ) {}

  async execute(
    request:
      RolePhaseRealTransportRequest,
  ): Promise<
    SingleUseRolePhaseTransportResult
  > {
    this.events.push(
      'inner_execute',
    );

    this.attempts +=
      1;

    if (
      this.consumed
    ) {
      throw new Error(
        'Fake inner transport consumido.',
      );
    }

    this.consumed =
      true;

    this.mutationCalls +=
      1;

    return {
      schemaVersion:
        1,

      status:
        'applied',

      guildId:
        request.guildId,

      operationId:
        request.operationId,

      blueprintId:
        request.blueprintId,

      rolePhasePlanFingerprint:
        request
          .rolePhasePlanFingerprint,

      requestFingerprint:
        request.requestFingerprint,

      actualId:
        `fake-${request.blueprintId}`,

      payload:
        structuredClone(
          request.payload,
        ),

      observed: {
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
          request.payload.permissions,
      },

      attempts:
        1,

      mutationCalls:
        1,

      executionAllowed:
        false,
    };
  }

  isConsumed():
    boolean {
    return this.consumed;
  }

  getAttempts():
    number {
    return this.attempts;
  }

  getMutationCalls():
    number {
    return this.mutationCalls;
  }
}

const SESSION =
  {
    sessionId:
      '1234567890abcdef12345678',
  } as
    RolePhaseExecutionSessionView;

const AUTHORIZATION_CLAIM =
  {
    claimFingerprint:
      'c'.repeat(
        64,
      ),
  } as
    RolePhaseDurableSingleOperationClaim;

const AUTHORIZATION_PACKAGE =
  {
    packageFingerprint:
      'd'.repeat(
        64,
      ),
  } as
    RolePhaseLiveAuthorizationPackage;

function claimedAttemptResult():
  RolePhaseDurableRealRunAttemptClaimResult {
  return {
    schemaVersion:
      1,

    status:
      'claimed',

    blockReason:
      null,

    authorizationVerification:
      {} as
        RolePhaseDurableRealRunAttemptClaimResult[
          'authorizationVerification'
        ],

    packageVerification:
      {} as
        RolePhaseDurableRealRunAttemptClaimResult[
          'packageVerification'
        ],

    claim:
      {} as NonNullable<
        RolePhaseDurableRealRunAttemptClaimResult[
          'claim'
        ]
      >,

    markerPath:
      '/fake/attempt.json',

    claimAcquiredThisRun:
      true,

    sessionOpportunityConsumed:
      true,

    transportCalls:
      0,

    mutationCalls:
      0,

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  };
}

function blockedAttemptResult():
  RolePhaseDurableRealRunAttemptClaimResult {
  return {
    schemaVersion:
      1,

    status:
      'blocked',

    blockReason:
      'authorization_validation_failed',

    authorizationVerification:
      {} as
        RolePhaseDurableRealRunAttemptClaimResult[
          'authorizationVerification'
        ],

    packageVerification:
      {} as
        RolePhaseDurableRealRunAttemptClaimResult[
          'packageVerification'
        ],

    claim:
      null,

    markerPath:
      null,

    claimAcquiredThisRun:
      false,

    sessionOpportunityConsumed:
      false,

    transportCalls:
      0,

    mutationCalls:
      0,

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  };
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

/*
 * ======================================================
 * TEST 1 — FULL LOCAL COMPOSITION
 * ======================================================
 *
 * PRE1
 * → HUMAN
 * → PRE2
 * → Attempt Claim
 * → factory
 * → inner execute
 * → POST
 */
{
  const events:
    string[] =
    [];

  const request =
    requestFor();

  const provider =
    new SequenceSnapshotProvider(
      [
        snapshot(
          request,
          isoOffset(
            BASE_NOW,
            -1000,
          ),
        ),

        snapshot(
          request,
          BASE_NOW,
        ),

        postSnapshot(
          request,
          isoOffset(
            BASE_NOW,
            1000,
          ),
        ),
      ],
      events,
    );

  const io =
    new FakeIO(
      events,
    );

  let claimCalls =
    0;

  let factoryCalls =
    0;

  const transport =
    new RolePhasePostAuthorizationAttemptTransport({
      attemptsDirectory:
        '/fake/attempts',

      session:
        SESSION,

      plan:
        PLAN,

      request,

      authorizationClaim:
        AUTHORIZATION_CLAIM,

      authorizationPackage:
        AUTHORIZATION_PACKAGE,

      transportFactory:
        () => {
          factoryCalls +=
            1;

          events.push(
            'factory',
          );

          return new FakeInnerTransport(
            events,
          );
        },

      now:
        () =>
          new Date(
            BASE_NOW,
          ),

      testing: {
        attemptClaimer:
          async () => {
            claimCalls +=
              1;

            events.push(
              'claim',
            );

            return claimedAttemptResult();
          },
      },
    });

  const result =
    await runRolePhaseActionTimeOrchestrator({
      plan:
        PLAN,

      request,

      snapshotProvider:
        provider,

      humanAuthorizer:
        humanAuthorizer(
          io,
        ),

      transport,

      now:
        () =>
          new Date(
            BASE_NOW,
          ),
    });

  assert.equal(
    result.status,
    'completed_local',
  );

  assert.equal(
    result.requiresManualInspection,
    false,
  );

  assert.equal(
    result.mutationCalls,
    1,
  );

  assert.equal(
    provider.captures,
    3,
  );

  assert.equal(
    claimCalls,
    1,
  );

  assert.equal(
    factoryCalls,
    1,
  );

  assert.equal(
    transport.isAttemptClaimAcquired(),
    true,
  );

  assert.equal(
    transport.isTransportConstructed(),
    true,
  );

  assert.deepEqual(
    events,
    [
      'snapshot:0',
      'human_read',
      'snapshot:1',
      'claim',
      'factory',
      'inner_execute',
      'snapshot:2',
    ],
  );
}

/*
 * ======================================================
 * TEST 2 — PRE2 DRIFT → ZERO CLAIMS
 * ======================================================
 */
{
  const events:
    string[] =
    [];

  const request =
    requestFor();

  const pre1 =
    snapshot(
      request,
      isoOffset(
        BASE_NOW,
        -1000,
      ),
    );

  const pre2 =
    snapshot(
      request,
      BASE_NOW,
    );

  const channel =
    pre2.channels[0];

  if (
    !channel
  ) {
    throw new Error(
      'Canal fake ausente.',
    );
  }

  channel.name =
    'general-drifted';

  let claimCalls =
    0;

  let factoryCalls =
    0;

  const transport =
    new RolePhasePostAuthorizationAttemptTransport({
      attemptsDirectory:
        '/fake/attempts',

      session:
        SESSION,

      plan:
        PLAN,

      request,

      authorizationClaim:
        AUTHORIZATION_CLAIM,

      authorizationPackage:
        AUTHORIZATION_PACKAGE,

      transportFactory:
        () => {
          factoryCalls +=
            1;

          return new FakeInnerTransport(
            events,
          );
        },

      now:
        () =>
          new Date(
            BASE_NOW,
          ),

      testing: {
        attemptClaimer:
          async () => {
            claimCalls +=
              1;

            return claimedAttemptResult();
          },
      },
    });

  const result =
    await runRolePhaseActionTimeOrchestrator({
      plan:
        PLAN,

      request,

      snapshotProvider:
        new SequenceSnapshotProvider(
          [
            pre1,
            pre2,
          ],
          events,
        ),

      humanAuthorizer:
        humanAuthorizer(
          new FakeIO(
            events,
          ),
        ),

      transport,

      now:
        () =>
          new Date(
            BASE_NOW,
          ),
    });

  assert.equal(
    result.status,
    'blocked_before_transport',
  );

  assert.equal(
    claimCalls,
    0,
  );

  assert.equal(
    factoryCalls,
    0,
  );

  assert.equal(
    transport.isConsumed(),
    false,
  );

  assert.equal(
    transport.getAttempts(),
    0,
  );

  assert.equal(
    transport.getMutationCalls(),
    0,
  );
}

/*
 * ======================================================
 * TEST 3 — HUMAN REJECTION → ZERO CLAIMS
 * ======================================================
 */
{
  const events:
    string[] =
    [];

  const request =
    requestFor();

  const io =
    new FakeIO(
      events,
    );

  io.answer =
    'REJECT';

  let claimCalls =
    0;

  let factoryCalls =
    0;

  const transport =
    new RolePhasePostAuthorizationAttemptTransport({
      attemptsDirectory:
        '/fake/attempts',

      session:
        SESSION,

      plan:
        PLAN,

      request,

      authorizationClaim:
        AUTHORIZATION_CLAIM,

      authorizationPackage:
        AUTHORIZATION_PACKAGE,

      transportFactory:
        () => {
          factoryCalls +=
            1;

          return new FakeInnerTransport(
            events,
          );
        },

      now:
        () =>
          new Date(
            BASE_NOW,
          ),

      testing: {
        attemptClaimer:
          async () => {
            claimCalls +=
              1;

            return claimedAttemptResult();
          },
      },
    });

  const result =
    await runRolePhaseActionTimeOrchestrator({
      plan:
        PLAN,

      request,

      snapshotProvider:
        new SequenceSnapshotProvider(
          [
            snapshot(
              request,
              isoOffset(
                BASE_NOW,
                -1000,
              ),
            ),

            snapshot(
              request,
              BASE_NOW,
            ),
          ],
          events,
        ),

      humanAuthorizer:
        humanAuthorizer(
          io,
        ),

      transport,

      now:
        () =>
          new Date(
            BASE_NOW,
          ),
    });

  assert.equal(
    result.status,
    'blocked_before_transport',
  );

  assert.equal(
    claimCalls,
    0,
  );

  assert.equal(
    factoryCalls,
    0,
  );

  assert.equal(
    transport.getAttempts(),
    0,
  );

  assert.equal(
    transport.getMutationCalls(),
    0,
  );
}

/*
 * ======================================================
 * TEST 4 — ATTEMPT CLAIM BLOCKED
 * ======================================================
 *
 * PRE1/AUTH/PRE2 sí ocurren.
 * Inner transport nunca se materializa.
 */
{
  const events:
    string[] =
    [];

  const request =
    requestFor();

  let claimCalls =
    0;

  let factoryCalls =
    0;

  const transport =
    new RolePhasePostAuthorizationAttemptTransport({
      attemptsDirectory:
        '/fake/attempts',

      session:
        SESSION,

      plan:
        PLAN,

      request,

      authorizationClaim:
        AUTHORIZATION_CLAIM,

      authorizationPackage:
        AUTHORIZATION_PACKAGE,

      transportFactory:
        () => {
          factoryCalls +=
            1;

          events.push(
            'SHOULD_NOT_BUILD',
          );

          return new FakeInnerTransport(
            events,
          );
        },

      now:
        () =>
          new Date(
            BASE_NOW,
          ),

      testing: {
        attemptClaimer:
          async () => {
            claimCalls +=
              1;

            events.push(
              'claim',
            );

            return blockedAttemptResult();
          },
      },
    });

  const provider =
    new SequenceSnapshotProvider(
      [
        snapshot(
          request,
          isoOffset(
            BASE_NOW,
            -1000,
          ),
        ),

        snapshot(
          request,
          BASE_NOW,
        ),
      ],
      events,
    );

  const result =
    await runRolePhaseActionTimeOrchestrator({
      plan:
        PLAN,

      request,

      snapshotProvider:
        provider,

      humanAuthorizer:
        humanAuthorizer(
          new FakeIO(
            events,
          ),
        ),

      transport,

      now:
        () =>
          new Date(
            BASE_NOW,
          ),
    });

  assert.equal(
    result.status,
    'transport_failed',
  );

  assert.equal(
    result.requiresManualInspection,
    false,
  );

  assert.equal(
    claimCalls,
    1,
  );

  assert.equal(
    factoryCalls,
    0,
  );

  assert.equal(
    provider.captures,
    2,
  );

  assert.equal(
    transport.isTransportConstructed(),
    false,
  );

  assert.equal(
    transport.getMutationCalls(),
    0,
  );

  assert.equal(
    events.includes(
      'SHOULD_NOT_BUILD',
    ),
    false,
  );

  assert.equal(
    events.includes(
      'inner_execute',
    ),
    false,
  );
}

console.log('');
console.log(
  'Role Phase Post-Authorization Attempt Composition v1 — LOCAL ONLY',
);
console.log('');
console.log(
  'PRE1 → HUMAN → PRE2 → CLAIM → FACTORY → TRANSPORT → POST: SÍ',
);
console.log(
  'PRE2 drift → Attempt Claim: 0',
);
console.log(
  'Human rejection → Attempt Claim: 0',
);
console.log(
  'Attempt Claim blocked → inner transport: 0',
);
console.log('');
console.log(
  'HUMAN AUTHORIZER REAL: SÍ',
);
console.log(
  'ACTION-TIME ORCHESTRATOR REAL: SÍ',
);
console.log(
  'POST-AUTH ADAPTER REAL: SÍ',
);
console.log(
  'ATTEMPT CLAIM: FAKE',
);
console.log(
  'INNER TRANSPORT: FAKE',
);
console.log(
  'DISCORD.JS: NO',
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
  'FILESYSTEM CLAIM REAL: NO',
);
console.log(
  'MUTACIONES DISCORD REALES: 0',
);
console.log('');
console.log(
  'Prueba completa: SÍ',
);
