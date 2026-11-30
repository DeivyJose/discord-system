import {
  readFile,
} from 'node:fs/promises';

import path from 'node:path';

import type {
  DiscordGuildSnapshot,
} from '../inspector/types.js';

import type {
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import {
  evaluateRolePhaseLiveReadOnlyPreflight,
} from './rolePhaseLiveReadOnlyPreflight.js';

import type {
  RolePhaseLiveReadOnlyBotObservation,
} from './rolePhaseLiveReadOnlyPreflightTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import {
  createRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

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

const SNAPSHOT =
  await readJson<
    DiscordGuildSnapshot
  >(
    '.data',
    'discord-snapshots',
    'latest.json',
  );

const firstAutomatic =
  PLAN.automatic[0];

if (
  !firstAutomatic
) {
  throw new Error(
    'Role Phase Plan sin operación automática para fixtures.',
  );
}

const NOW =
  new Date(
    '2026-11-30T23:45:00.000Z',
  );

const NOW_MS =
  NOW.getTime();

const request =
  createRolePhaseRealTransportRequest(
    PLAN,
    firstAutomatic.operationId,
    NOW,
  );

function freshSnapshot():
  DiscordGuildSnapshot {
  const snapshot =
    structuredClone(
      SNAPSHOT,
    );

  snapshot.guild.id =
    request.guildId;

  snapshot.capturedAt =
    new Date(
      NOW_MS -
      30 * 1000,
    ).toISOString();

  /*
   * El fixture válido exige target ausente.
   */
  snapshot.roles =
    snapshot.roles.filter(
      role =>
        role.name !==
          request.payload.name,
    );

  return snapshot;
}

function sessionFor(
  snapshot:
    DiscordGuildSnapshot,
): RolePhaseExecutionSessionView {
  const gateFingerprint =
    'a'.repeat(
      64,
    );

  const gateEnvelopeFingerprint =
    'b'.repeat(
      64,
    );

  const provenanceFingerprint =
    PLAN.source
      .provenanceFingerprint;

  const approvalReceiptId =
    'c'.repeat(
      24,
    );

  return {
    schemaVersion:
      6,

    status:
      'ready',

    sessionId:
      '700000000000000000000001',

    gateFingerprint,

    gateEnvelopeFingerprint,

    provenanceFingerprint,

    approvalReceiptId,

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
        gateEnvelopeFingerprint,

      recalculatedGateEnvelopeFingerprint:
        gateEnvelopeFingerprint,

      executionAllowed:
        false,
    },

    receiptClaim: {
      schemaVersion:
        3,

      claimed:
        true,

      sessionId:
        '700000000000000000000001',

      receiptId:
        approvalReceiptId,

      gateFingerprint,

      gateEnvelopeFingerprint,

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
      snapshotCapturedAt:
        snapshot.capturedAt,

      receiptExpiresAt:
        new Date(
          NOW_MS +
          10 * 60 * 1000,
        ).toISOString(),
    },

    executionAllowed:
      false,
  };
}

const validAuthorized =
  freshSnapshot();

const validLive =
  structuredClone(
    validAuthorized,
  );

validLive.capturedAt =
  NOW.toISOString();

const validSession =
  sessionFor(
    validAuthorized,
  );

const validBot:
  RolePhaseLiveReadOnlyBotObservation = {
  id:
    '1565223705926172743',

  highestRoleId:
    '1565230355722670122',

  highestRoleName:
    'Compai',

  highestRolePosition:
    5,

  administrator:
    false,

  manageRoles:
    true,
};

const valid =
  evaluateRolePhaseLiveReadOnlyPreflight({
    session:
      validSession,

    plan:
      PLAN,

    request,

    authorizedSnapshot:
      validAuthorized,

    liveSnapshot:
      validLive,

    bot:
      validBot,

    now:
      NOW,
  });

const validReady =
  valid.status ===
    'ready_read_only' &&
  valid.summary.valid &&
  valid.summary
    .noStructuralDrift &&
  valid.summary
    .targetAbsent &&
  valid.summary
    .manageRolesSafe &&
  valid.summary
    .hierarchySafe &&
  valid.target
    .exactMatchCount ===
    0 &&
  valid.readOnly &&
  !valid.realRunAttemptClaimConsumed &&
  !valid.transportConstructed &&
  valid.transportCalls ===
    0 &&
  valid.mutationCalls ===
    0 &&
  !valid.executionAllowed &&
  !valid.realTransportAllowed;

/*
 * Administrator bloquea aunque ManageRoles exista.
 */
const administrator =
  evaluateRolePhaseLiveReadOnlyPreflight({
    session:
      validSession,

    plan:
      PLAN,

    request,

    authorizedSnapshot:
      validAuthorized,

    liveSnapshot:
      validLive,

    bot: {
      ...validBot,

      administrator:
        true,
    },

    now:
      NOW,
  });

const administratorBlocked =
  administrator.status ===
    'blocked' &&
  !administrator.summary
    .manageRolesSafe &&
  !administrator.summary
    .hierarchySafe &&
  administrator.mutationCalls ===
    0;

/*
 * Falta ManageRoles.
 */
const noManageRoles =
  evaluateRolePhaseLiveReadOnlyPreflight({
    session:
      validSession,

    plan:
      PLAN,

    request,

    authorizedSnapshot:
      validAuthorized,

    liveSnapshot:
      validLive,

    bot: {
      ...validBot,

      manageRoles:
        false,
    },

    now:
      NOW,
  });

const noManageRolesBlocked =
  noManageRoles.status ===
    'blocked' &&
  !noManageRoles.summary
    .manageRolesSafe &&
  noManageRoles.mutationCalls ===
    0;

/*
 * Target ya existe.
 */
const targetExistsLive =
  structuredClone(
    validLive,
  );

const firstRole =
  targetExistsLive.roles[0];

if (
  !firstRole
) {
  throw new Error(
    'Snapshot fixture sin roles.',
  );
}

firstRole.name =
  request.payload.name;

const targetExists =
  evaluateRolePhaseLiveReadOnlyPreflight({
    session:
      validSession,

    plan:
      PLAN,

    request,

    authorizedSnapshot:
      validAuthorized,

    liveSnapshot:
      targetExistsLive,

    bot:
      validBot,

    now:
      NOW,
  });

const targetExistsBlocked =
  targetExists.status ===
    'blocked' &&
  !targetExists.target.absent &&
  targetExists.target
    .exactMatchCount >=
    1 &&
  targetExists.mutationCalls ===
    0;

/*
 * Drift estructural sin target.
 */
const driftLive =
  structuredClone(
    validLive,
  );

const firstChannel =
  driftLive.channels[0];

if (
  !firstChannel
) {
  throw new Error(
    'Snapshot fixture sin canales.',
  );
}

firstChannel.name =
  `${firstChannel.name}-UNEXPECTED`;

const drift =
  evaluateRolePhaseLiveReadOnlyPreflight({
    session:
      validSession,

    plan:
      PLAN,

    request,

    authorizedSnapshot:
      validAuthorized,

    liveSnapshot:
      driftLive,

    bot:
      validBot,

    now:
      NOW,
  });

const driftBlocked =
  drift.status ===
    'blocked' &&
  !drift.summary
    .noStructuralDrift &&
  drift.drift
    ?.summary
    .driftDetected ===
    true &&
  drift.mutationCalls ===
    0;

/*
 * Live snapshot demasiado viejo.
 */
const oldLive =
  structuredClone(
    validLive,
  );

oldLive.capturedAt =
  new Date(
    NOW_MS -
    3 * 60 * 1000,
  ).toISOString();

const old =
  evaluateRolePhaseLiveReadOnlyPreflight({
    session:
      validSession,

    plan:
      PLAN,

    request,

    authorizedSnapshot:
      validAuthorized,

    liveSnapshot:
      oldLive,

    bot:
      validBot,

    now:
      NOW,
  });

const oldLiveBlocked =
  old.status ===
    'blocked' &&
  old.checks.some(
    check =>
      check.id ===
        'live_snapshot_freshness' &&
      check.status ===
        'block',
  );

/*
 * Session stale: >30 min.
 */
const staleAuthorized =
  freshSnapshot();

staleAuthorized.capturedAt =
  new Date(
    NOW_MS -
    30 * 60 * 1000 -
    1,
  ).toISOString();

const staleSession =
  sessionFor(
    staleAuthorized,
  );

const staleLive =
  structuredClone(
    staleAuthorized,
  );

staleLive.capturedAt =
  NOW.toISOString();

const stale =
  evaluateRolePhaseLiveReadOnlyPreflight({
    session:
      staleSession,

    plan:
      PLAN,

    request,

    authorizedSnapshot:
      staleAuthorized,

    liveSnapshot:
      staleLive,

    bot:
      validBot,

    now:
      NOW,
  });

const staleBlocked =
  stale.status ===
    'blocked' &&
  stale.authorizationVerification
    .status ===
    'blocked' &&
  stale.mutationCalls ===
    0;

const success =
  validReady &&
  administratorBlocked &&
  noManageRolesBlocked &&
  targetExistsBlocked &&
  driftBlocked &&
  oldLiveBlocked &&
  staleBlocked;

console.log('');
console.log(
  'Role Phase Live Read-Only Preflight v1 — LOCAL TESTS',
);
console.log('');

console.log(
  `Camino válido ready_read_only: ${validReady ? 'SÍ' : 'NO'}`,
);

console.log(
  `Administrator bloqueado: ${administratorBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Sin ManageRoles bloqueado: ${noManageRolesBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Target existente bloqueado: ${targetExistsBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Drift estructural bloqueado: ${driftBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Snapshot live viejo bloqueado: ${oldLiveBlocked ? 'SÍ' : 'NO'}`,
);

console.log(
  `Session stale bloqueada: ${staleBlocked ? 'SÍ' : 'NO'}`,
);

console.log('');
console.log(
  `Prueba completa: ${success ? 'SÍ' : 'NO'}`,
);

console.log('');
console.log(
  'LIVE CONNECTION: NO',
);

console.log(
  'REAL-RUN ATTEMPT CLAIM CONSUMED: NO',
);

console.log(
  'TRANSPORT CONSTRUCTED: NO',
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
