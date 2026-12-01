import assert from 'node:assert/strict';

import {
  RolePhasePostAuthorizationAttemptTransport,
  RolePhasePostAuthorizationAttemptTransportError,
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

import type {
  RolePhaseActionTimeTransport,
} from './rolePhaseActionTimeOrchestratorTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  SingleUseRolePhaseTransportResult,
} from './rolePhaseSingleOperationTransportTypes.js';

const operationId =
  'create_role:role_police_coronel';

const blueprintId =
  'role_police_coronel';

const guildId =
  '1494545796492824656';

const planFingerprint =
  'a'.repeat(
    64,
  );

const requestFingerprint =
  'b'.repeat(
    64,
  );

function requestFixture():
  RolePhaseRealTransportRequest {
  return {
    schemaVersion:
      1,

    generatedAt:
      '2026-12-01T00:00:00.000Z',

    guildId,

    rolePhasePlanFingerprint:
      planFingerprint,

    operationId,

    blueprintId,

    payload: {
      name:
        'Coronel',

      permissions:
        '0',

      hoist:
        false,

      mentionable:
        false,
    },

    requestFingerprint,

    executionAllowed:
      false,
  } as RolePhaseRealTransportRequest;
}

const plan =
  {
    planFingerprint,
  } as
    RolePhasePlan;

const session =
  {
    sessionId:
      '1234567890abcdef12345678',
  } as
    RolePhaseExecutionSessionView;

const authorizationClaim =
  {
    claimFingerprint:
      'c'.repeat(
        64,
      ),
  } as
    RolePhaseDurableSingleOperationClaim;

const authorizationPackage =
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
      '/local-test/attempt.json',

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

    private readonly failAfterMutation =
      false,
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
        'fake inner transport consumed',
      );
    }

    this.consumed =
      true;

    this.mutationCalls +=
      1;

    if (
      this.failAfterMutation
    ) {
      throw new Error(
        'fake ambiguous remote failure',
      );
    }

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
        '999999999999999999',

      payload:
        structuredClone(
          request.payload,
        ),

      observed: {
        id:
          '999999999999999999',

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

function baseOptions(
  events:
    string[],
) {
  const request =
    requestFixture();

  return {
    attemptsDirectory:
      '/local-test/attempts',

    session,

    plan,

    request,

    authorizationClaim,

    authorizationPackage,

    transportFactory:
      (): RolePhaseActionTimeTransport => {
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
          '2026-12-01T00:01:00.000Z',
        ),

    testing: {
      requestVerifier:
        (
          _plan:
            RolePhasePlan,

          _request:
            RolePhaseRealTransportRequest,

          _now:
            Date,
        ): boolean => {
          events.push(
            'verify',
          );

          return true;
        },

      attemptClaimer:
        async () => {
          events.push(
            'claim',
          );

          return claimedAttemptResult();
        },
    },
  };
}

/*
 * TEST 1
 *
 * Orden exacto:
 * verify → claim → factory → inner execute.
 */
{
  const events:
    string[] =
    [];

  const options =
    baseOptions(
      events,
    );

  const transport =
    new RolePhasePostAuthorizationAttemptTransport(
      options,
    );

  const result =
    await transport.execute(
      structuredClone(
        options.request,
      ),
    );

  assert.equal(
    result.status,
    'applied',
  );

  assert.deepEqual(
    events,
    [
      'verify',
      'claim',
      'factory',
      'inner_execute',
    ],
  );

  assert.equal(
    transport.isAttemptClaimAcquired(),
    true,
  );

  assert.equal(
    transport.isTransportConstructed(),
    true,
  );

  assert.equal(
    transport.getAttempts(),
    1,
  );

  assert.equal(
    transport.getMutationCalls(),
    1,
  );
}

/*
 * TEST 2
 *
 * Claim bloqueado:
 * factory NO debe construirse.
 */
{
  const events:
    string[] =
    [];

  const options =
    baseOptions(
      events,
    );

  options.testing.attemptClaimer =
    async () => {
      events.push(
        'claim',
      );

      return blockedAttemptResult();
    };

  const transport =
    new RolePhasePostAuthorizationAttemptTransport(
      options,
    );

  await assert.rejects(
    () =>
      transport.execute(
        structuredClone(
          options.request,
        ),
      ),

    (
      error:
        unknown,
    ) =>
      error instanceof
        RolePhasePostAuthorizationAttemptTransportError &&
      error.code ===
        'ROLE_PHASE_POST_AUTH_ATTEMPT_CLAIM_BLOCKED',
  );

  assert.deepEqual(
    events,
    [
      'verify',
      'claim',
    ],
  );

  assert.equal(
    transport.isTransportConstructed(),
    false,
  );

  assert.equal(
    transport.getMutationCalls(),
    0,
  );
}

/*
 * TEST 3
 *
 * Request diferente:
 * ni verifier, ni claim, ni factory.
 */
{
  const events:
    string[] =
    [];

  const options =
    baseOptions(
      events,
    );

  const transport =
    new RolePhasePostAuthorizationAttemptTransport(
      options,
    );

  const altered =
    structuredClone(
      options.request,
    );

  altered.blueprintId =
    'role_police_officer';

  await assert.rejects(
    () =>
      transport.execute(
        altered,
      ),

    (
      error:
        unknown,
    ) =>
      error instanceof
        RolePhasePostAuthorizationAttemptTransportError &&
      error.code ===
        'ROLE_PHASE_POST_AUTH_REQUEST_MISMATCH',
  );

  assert.deepEqual(
    events,
    [],
  );

  assert.equal(
    transport.isAttemptClaimAcquired(),
    false,
  );

  assert.equal(
    transport.isTransportConstructed(),
    false,
  );
}

/*
 * TEST 4
 *
 * Después del primer execute,
 * retry siempre bloqueado.
 */
{
  const events:
    string[] =
    [];

  const options =
    baseOptions(
      events,
    );

  const transport =
    new RolePhasePostAuthorizationAttemptTransport(
      options,
    );

  await transport.execute(
    structuredClone(
      options.request,
    ),
  );

  await assert.rejects(
    () =>
      transport.execute(
        structuredClone(
          options.request,
        ),
      ),

    (
      error:
        unknown,
    ) =>
      error instanceof
        RolePhasePostAuthorizationAttemptTransportError &&
      error.code ===
        'ROLE_PHASE_POST_AUTH_SINGLE_USE_CONSUMED',
  );

  assert.equal(
    events.filter(
      event =>
        event ===
          'claim',
    ).length,
    1,
  );

  assert.equal(
    events.filter(
      event =>
        event ===
          'factory',
    ).length,
    1,
  );
}

/*
 * TEST 5
 *
 * Si factory falla DESPUÉS del claim,
 * Attempt Claim permanece adquirido.
 */
{
  const events:
    string[] =
    [];

  const options =
    baseOptions(
      events,
    );

  options.transportFactory =
    () => {
      events.push(
        'factory',
      );

      throw new Error(
        'fake factory failure',
      );
    };

  const transport =
    new RolePhasePostAuthorizationAttemptTransport(
      options,
    );

  await assert.rejects(
    () =>
      transport.execute(
        structuredClone(
          options.request,
        ),
      ),

    (
      error:
        unknown,
    ) =>
      error instanceof
        RolePhasePostAuthorizationAttemptTransportError &&
      error.code ===
        'ROLE_PHASE_POST_AUTH_TRANSPORT_FACTORY_FAILED',
  );

  assert.equal(
    transport.isAttemptClaimAcquired(),
    true,
  );

  assert.equal(
    transport.isTransportConstructed(),
    false,
  );

  assert.equal(
    transport.getMutationCalls(),
    0,
  );

  assert.deepEqual(
    events,
    [
      'verify',
      'claim',
      'factory',
    ],
  );
}

/*
 * TEST 6
 *
 * Fallo después de mutationCalls=1:
 * outer transport debe exponer la ambigüedad.
 */
{
  const events:
    string[] =
    [];

  const options =
    baseOptions(
      events,
    );

  options.transportFactory =
    () => {
      events.push(
        'factory',
      );

      return new FakeInnerTransport(
        events,
        true,
      );
    };

  const transport =
    new RolePhasePostAuthorizationAttemptTransport(
      options,
    );

  await assert.rejects(
    () =>
      transport.execute(
        structuredClone(
          options.request,
        ),
      ),
  );

  assert.equal(
    transport.isAttemptClaimAcquired(),
    true,
  );

  assert.equal(
    transport.isTransportConstructed(),
    true,
  );

  assert.equal(
    transport.getMutationCalls(),
    1,
  );

  assert.deepEqual(
    events,
    [
      'verify',
      'claim',
      'factory',
      'inner_execute',
    ],
  );
}

console.log('');
console.log(
  'Role Phase Post-Authorization Attempt Transport v1 — LOCAL ONLY',
);
console.log('');
console.log(
  'Claim antes de construir transport: SÍ',
);
console.log(
  'Claim bloqueado no construye transport: SÍ',
);
console.log(
  'Request distinto bloquea antes del claim: SÍ',
);
console.log(
  'Retry bloqueado: SÍ',
);
console.log(
  'Fallo factory después del claim consume oportunidad: SÍ',
);
console.log(
  'mutationCalls remoto ambiguo preservado: SÍ',
);
console.log('');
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
  'REAL CLAIM FILESYSTEM: NO',
);
console.log(
  'MUTACIONES REALES: 0',
);
console.log('');
console.log(
  'Prueba completa: SÍ',
);

/*
 * TEST 7
 *
 * Request deja de ser válido justo antes del claim:
 * no claim, no factory.
 */
{
  const events:
    string[] =
    [];

  const options =
    baseOptions(
      events,
    );

  options.testing.requestVerifier =
    (
      _plan:
        RolePhasePlan,

      _request:
        RolePhaseRealTransportRequest,

      _now:
        Date,
    ): boolean => {
      events.push(
        'verify',
      );

      return false;
    };

  const transport =
    new RolePhasePostAuthorizationAttemptTransport(
      options,
    );

  await assert.rejects(
    () =>
      transport.execute(
        structuredClone(
          options.request,
        ),
      ),

    (
      error:
        unknown,
    ) =>
      error instanceof
        RolePhasePostAuthorizationAttemptTransportError &&
      error.code ===
        'ROLE_PHASE_POST_AUTH_REQUEST_REJECTED',
  );

  assert.deepEqual(
    events,
    [
      'verify',
    ],
  );

  assert.equal(
    transport.isAttemptClaimAcquired(),
    false,
  );

  assert.equal(
    transport.isTransportConstructed(),
    false,
  );

  assert.equal(
    transport.getMutationCalls(),
    0,
  );
}

/*
 * TEST 8
 *
 * status=claimed pero resultado inconsistente:
 * la oportunidad se considera consumida y
 * factory NO debe construirse.
 */
{
  const events:
    string[] =
    [];

  const options =
    baseOptions(
      events,
    );

  options.testing.attemptClaimer =
    async () => {
      events.push(
        'claim',
      );

      const result =
        claimedAttemptResult();

      result.sessionOpportunityConsumed =
        false;

      return result;
    };

  const transport =
    new RolePhasePostAuthorizationAttemptTransport(
      options,
    );

  await assert.rejects(
    () =>
      transport.execute(
        structuredClone(
          options.request,
        ),
      ),

    (
      error:
        unknown,
    ) =>
      error instanceof
        RolePhasePostAuthorizationAttemptTransportError &&
      error.code ===
        'ROLE_PHASE_POST_AUTH_ATTEMPT_CLAIM_INVALID',
  );

  assert.deepEqual(
    events,
    [
      'verify',
      'claim',
    ],
  );

  assert.equal(
    transport.isAttemptClaimAcquired(),
    true,
  );

  assert.equal(
    transport.isTransportConstructed(),
    false,
  );

  assert.equal(
    transport.getMutationCalls(),
    0,
  );
}

/*
 * TEST 9
 *
 * Después del Attempt Claim, un inner transport
 * no virgen bloquea antes de delegar execute().
 */
{
  const events:
    string[] =
    [];

  class NonPristineTransport
  implements RolePhaseActionTimeTransport {
    async execute(
      _request:
        RolePhaseRealTransportRequest,
    ): Promise<
      SingleUseRolePhaseTransportResult
    > {
      events.push(
        'SHOULD_NOT_EXECUTE',
      );

      throw new Error(
        'inner execute no debía alcanzarse',
      );
    }

    isConsumed():
      boolean {
      return false;
    }

    getAttempts():
      number {
      return 1;
    }

    getMutationCalls():
      number {
      return 0;
    }
  }

  const options =
    baseOptions(
      events,
    );

  options.transportFactory =
    () => {
      events.push(
        'factory',
      );

      return new NonPristineTransport();
    };

  const transport =
    new RolePhasePostAuthorizationAttemptTransport(
      options,
    );

  await assert.rejects(
    () =>
      transport.execute(
        structuredClone(
          options.request,
        ),
      ),

    (
      error:
        unknown,
    ) =>
      error instanceof
        RolePhasePostAuthorizationAttemptTransportError &&
      error.code ===
        'ROLE_PHASE_POST_AUTH_INNER_TRANSPORT_NOT_PRISTINE',
  );

  assert.deepEqual(
    events,
    [
      'verify',
      'claim',
      'factory',
    ],
  );

  assert.equal(
    transport.isAttemptClaimAcquired(),
    true,
  );

  assert.equal(
    transport.isTransportConstructed(),
    true,
  );

  assert.equal(
    transport.getMutationCalls(),
    0,
  );
}

console.log('');
console.log(
  'Additional fail-closed branches: SÍ',
);
console.log(
  'Invalid request before claim: SÍ',
);
console.log(
  'Inconsistent claimed result blocks factory: SÍ',
);
console.log(
  'Non-pristine inner transport blocks dispatch: SÍ',
);
