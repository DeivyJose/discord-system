import {
  createHash,
  timingSafeEqual,
} from 'node:crypto';

import {
  mkdir,
  open,
} from 'node:fs/promises';

import path from 'node:path';

import {
  ROLE_PHASE_MAX_SNAPSHOT_AGE_MS,
} from './rolePhaseActionTimeAuthorization.js';

import {
  verifyRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseDurableAuthorizationCheck,
  RolePhaseDurableAuthorizationClaimResult,
  RolePhaseDurableAuthorizationVerification,
  RolePhaseDurableSingleOperationClaim,
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

const HEX_24 =
  /^[a-f0-9]{24}$/i;

const HEX_64 =
  /^[a-f0-9]{64}$/i;

const CLAIM_DOMAIN =
  'the-clock:role-phase-durable-single-operation-authorization:v1';

function addCheck(
  checks:
    RolePhaseDurableAuthorizationCheck[],

  id:
    string,

  ok:
    boolean,

  pass:
    string,

  block:
    string,
): void {
  checks.push({
    id,

    status:
      ok
        ? 'pass'
        : 'block',

    details:
      ok
        ? pass
        : block,
  });
}

function validDateMs(
  value:
    string,
): number | null {
  const valueMs =
    new Date(
      value,
    ).getTime();

  return Number.isFinite(
    valueMs,
  )
    ? valueMs
    : null;
}

function sha256(
  value:
    string,
): string {
  return createHash(
    'sha256',
  )
    .update(
      value,
      'utf8',
    )
    .digest(
      'hex',
    );
}

function safeHashEqual(
  left:
    string,

  right:
    string,
): boolean {
  if (
    !HEX_64.test(
      left,
    ) ||
    !HEX_64.test(
      right,
    )
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(
      left,
      'hex',
    ),

    Buffer.from(
      right,
      'hex',
    ),
  );
}

interface ClaimFingerprintInput {
  schemaVersion: 1;

  fingerprintVersion: 1;

  sessionId: string;

  guildId: string;

  gateFingerprint: string;

  gateEnvelopeFingerprint: string;

  provenanceFingerprint: string;

  approvalReceiptId: string;

  rolePhasePlanFingerprint: string;

  operationId: string;

  blueprintId: string;

  requestFingerprint: string;

  sourceSnapshotCapturedAt: string;

  receiptExpiresAt: string;

  claimedAt: string;

  executionAllowed: false;

  realTransportAllowed: false;
}

export function createRolePhaseDurableSingleOperationClaimFingerprint(
  input:
    ClaimFingerprintInput,
): string {
  return sha256(
    [
      CLAIM_DOMAIN,
      JSON.stringify(
        input,
      ),
    ].join(
      '\n',
    ),
  );
}

function claimWithoutFingerprint(
  claim:
    RolePhaseDurableSingleOperationClaim,
): ClaimFingerprintInput {
  return {
    schemaVersion:
      claim.schemaVersion,

    fingerprintVersion:
      claim.fingerprintVersion,

    sessionId:
      claim.sessionId,

    guildId:
      claim.guildId,

    gateFingerprint:
      claim.gateFingerprint,

    gateEnvelopeFingerprint:
      claim.gateEnvelopeFingerprint,

    provenanceFingerprint:
      claim.provenanceFingerprint,

    approvalReceiptId:
      claim.approvalReceiptId,

    rolePhasePlanFingerprint:
      claim.rolePhasePlanFingerprint,

    operationId:
      claim.operationId,

    blueprintId:
      claim.blueprintId,

    requestFingerprint:
      claim.requestFingerprint,

    sourceSnapshotCapturedAt:
      claim.sourceSnapshotCapturedAt,

    receiptExpiresAt:
      claim.receiptExpiresAt,

    claimedAt:
      claim.claimedAt,

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  };
}

export function verifyRolePhaseDurableSingleOperationClaim(
  claim:
    RolePhaseDurableSingleOperationClaim,

  expected: {
    session:
      RolePhaseExecutionSessionView;

    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;
  },
): boolean {
  const expectedFingerprint =
    createRolePhaseDurableSingleOperationClaimFingerprint(
      claimWithoutFingerprint(
        claim,
      ),
    );

  return (
    claim.schemaVersion ===
      1 &&
    claim.fingerprintVersion ===
      1 &&
    claim.executionAllowed ===
      false &&
    claim.realTransportAllowed ===
      false &&
    safeHashEqual(
      claim.claimFingerprint,
      expectedFingerprint,
    ) &&
    claim.sessionId ===
      expected.session.sessionId &&
    claim.guildId ===
      expected.request.guildId &&
    claim.gateFingerprint ===
      expected.session.gateFingerprint &&
    claim.gateEnvelopeFingerprint ===
      expected.session
        .gateEnvelopeFingerprint &&
    claim.provenanceFingerprint ===
      expected.session
        .provenanceFingerprint &&
    claim.approvalReceiptId ===
      expected.session
        .approvalReceiptId &&
    claim.rolePhasePlanFingerprint ===
      expected.plan.planFingerprint &&
    claim.operationId ===
      expected.request.operationId &&
    claim.blueprintId ===
      expected.request.blueprintId &&
    claim.requestFingerprint ===
      expected.request
        .requestFingerprint &&
    claim.sourceSnapshotCapturedAt ===
      expected.session.source
        .snapshotCapturedAt &&
    claim.receiptExpiresAt ===
      expected.session.source
        .receiptExpiresAt
  );
}

export function verifyRolePhaseDurableSingleOperationAuthorization(
  options: {
    session:
      RolePhaseExecutionSessionView;

    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;

    now?:
      Date;
  },
): RolePhaseDurableAuthorizationVerification {
  const now =
    options.now ??
    new Date();

  const checks:
    RolePhaseDurableAuthorizationCheck[] =
    [];

  const {
    session,
    plan,
    request,
  } =
    options;

  /*
   * ======================================================
   * 1. EXECUTION SESSION v6
   * ======================================================
   */
  addCheck(
    checks,
    'session_schema',
    session.schemaVersion ===
      6,
    'Execution Session schema v6.',
    'Role Phase requiere Execution Session schema v6.',
  );

  addCheck(
    checks,
    'session_status',
    session.status ===
      'ready',
    'Execution Session está ready.',
    'Execution Session no está ready.',
  );

  addCheck(
    checks,
    'session_execution_boundary',
    session.executionAllowed ===
      false,
    'Session conserva executionAllowed=false.',
    'Session alteró su execution boundary.',
  );

  addCheck(
    checks,
    'session_identifiers',
    HEX_24.test(
      session.sessionId,
    ) &&
      HEX_64.test(
        session.gateFingerprint,
      ) &&
      HEX_64.test(
        session
          .gateEnvelopeFingerprint,
      ) &&
      HEX_64.test(
        session
          .provenanceFingerprint,
      ) &&
      HEX_24.test(
        session
          .approvalReceiptId,
      ),
    'Identificadores Session tienen forma válida.',
    'Uno o más identificadores Session son inválidos.',
  );

  const noBlockChecks =
    session.checks.every(
      check =>
        check.status !==
          'block',
    );

  addCheck(
    checks,
    'session_checks',
    noBlockChecks,
    'Session no contiene checks bloqueantes.',
    'Session contiene checks bloqueantes.',
  );

  addCheck(
    checks,
    'session_executor_design',
    session.summary
      .readyForExecutorDesign ===
      true,
    'Session está lista para diseño de executor.',
    'Session no está lista para diseño de executor.',
  );

  /*
   * ======================================================
   * 2. CONTENT / PROVENANCE / ENVELOPE BINDINGS
   * ======================================================
   */
  const contentBindingValid =
    session.contentBinding
      .fingerprintVersion ===
      4 &&
    session.contentBinding
      .matchesGate ===
      true &&
    session.contentBinding
      .executionAllowed ===
      false &&
    session.contentBinding
      .expectedGateFingerprint ===
      session.gateFingerprint &&
    session.contentBinding
      .recalculatedGateFingerprint ===
      session.gateFingerprint;

  addCheck(
    checks,
    'content_binding',
    contentBindingValid,
    'Gate Content Fingerprint coincide exactamente.',
    'Content binding inválido.',
  );

  const provenanceBindingValid =
    session.provenanceBinding
      .fingerprintVersion ===
      1 &&
    session.provenanceBinding
      .matchesGate ===
      true &&
    session.provenanceBinding
      .executionAllowed ===
      false &&
    session.provenanceBinding
      .expectedProvenanceFingerprint ===
      session.provenanceFingerprint &&
    session.provenanceBinding
      .recalculatedProvenanceFingerprint ===
      session.provenanceFingerprint &&
    session.provenanceBinding
      .gateProvenanceFingerprint ===
      session.provenanceFingerprint &&
    session.provenanceBinding
      .receiptProvenanceFingerprint ===
      session.provenanceFingerprint;

  addCheck(
    checks,
    'provenance_binding',
    provenanceBindingValid,
    'Migration Provenance coincide exactamente.',
    'Provenance binding inválido.',
  );

  const envelopeBindingValid =
    session.envelopeBinding
      .fingerprintVersion ===
      1 &&
    session.envelopeBinding
      .matchesGate ===
      true &&
    session.envelopeBinding
      .executionAllowed ===
      false &&
    session.envelopeBinding
      .expectedGateEnvelopeFingerprint ===
      session.gateEnvelopeFingerprint &&
    session.envelopeBinding
      .recalculatedGateEnvelopeFingerprint ===
      session.gateEnvelopeFingerprint;

  addCheck(
    checks,
    'envelope_binding',
    envelopeBindingValid,
    'Gate Envelope coincide exactamente.',
    'Envelope binding inválido.',
  );

  /*
   * ======================================================
   * 3. RECEIPT CLAIM
   * ======================================================
   */
  const receiptClaim =
    session.receiptClaim;

  const receiptClaimValid =
    receiptClaim !==
      null &&
    receiptClaim.schemaVersion ===
      3 &&
    receiptClaim.claimed ===
      true &&
    receiptClaim.sessionId ===
      session.sessionId &&
    receiptClaim.receiptId ===
      session.approvalReceiptId &&
    receiptClaim.gateFingerprint ===
      session.gateFingerprint &&
    receiptClaim
      .gateEnvelopeFingerprint ===
      session.gateEnvelopeFingerprint &&
    receiptClaim
      .provenanceFingerprint ===
      session.provenanceFingerprint &&
    receiptClaim.executionAllowed ===
      false;

  addCheck(
    checks,
    'receipt_claim',
    receiptClaimValid,
    'Receipt Claim v3 pertenece exclusivamente a esta Session.',
    'Receipt Claim no coincide con la Session.',
  );

  /*
   * ======================================================
   * 4. ACTION-TIME FRESHNESS
   * ======================================================
   */
  const nowMs =
    now.getTime();

  const receiptExpiresMs =
    validDateMs(
      session.source
        .receiptExpiresAt,
    );

  const receiptFresh =
    Number.isFinite(
      nowMs,
    ) &&
    receiptExpiresMs !==
      null &&
    nowMs <
      receiptExpiresMs;

  addCheck(
    checks,
    'receipt_freshness',
    receiptFresh,
    `Receipt vigente hasta ${session.source.receiptExpiresAt}.`,
    'Receipt vencido o inválido.',
  );

  const snapshotMs =
    validDateMs(
      session.source
        .snapshotCapturedAt,
    );

  const snapshotAge =
    snapshotMs ===
      null
      ? Number.NaN
      : nowMs -
        snapshotMs;

  const snapshotFresh =
    Number.isFinite(
      nowMs,
    ) &&
    snapshotMs !==
      null &&
    snapshotAge >=
      0 &&
    snapshotAge <=
      ROLE_PHASE_MAX_SNAPSHOT_AGE_MS;

  addCheck(
    checks,
    'authorized_snapshot_freshness',
    snapshotFresh,
    'Snapshot autorizado está dentro del máximo de 30 minutos.',
    'Snapshot autorizado está stale, inválido o fechado en el futuro.',
  );

  /*
   * ======================================================
   * 5. ROLE PHASE PLAN
   * ======================================================
   */
  const planBoundaryValid =
    plan.schemaVersion ===
      1 &&
    plan.fingerprintVersion ===
      1 &&
    plan.summary.valid ===
      true &&
    plan.summary.block ===
      0 &&
    plan.controls
      .continuationAllowed ===
      false &&
    plan.controls
      .executionAllowed ===
      false &&
    HEX_64.test(
      plan.planFingerprint,
    ) &&
    HEX_64.test(
      plan.source
        .provenanceFingerprint,
    );

  addCheck(
    checks,
    'role_phase_plan_boundary',
    planBoundaryValid,
    'Role Phase Plan conserva sus fronteras seguras.',
    'Role Phase Plan no cumple su boundary.',
  );

  const planSessionBinding =
    plan.source
      .provenanceFingerprint ===
      session.provenanceFingerprint &&
    plan.guildId ===
      request.guildId &&
    request
      .rolePhasePlanFingerprint ===
      plan.planFingerprint;

  addCheck(
    checks,
    'plan_session_request_binding',
    planSessionBinding,
    'Plan, Session, provenance, Guild y request están ligados.',
    'Plan, Session y request no pertenecen a la misma autorización.',
  );

  /*
   * ======================================================
   * 6. EXACT ROLE PHASE REQUEST
   * ======================================================
   */
  const requestVerification =
    verifyRolePhaseRealTransportRequest(
      plan,
      request,
      now,
    );

  const requestValid =
    requestVerification
      .status ===
      'valid' &&
    requestVerification
      .summary
      .valid &&
    request.executionAllowed ===
      false &&
    HEX_64.test(
      request
        .requestFingerprint,
    );

  addCheck(
    checks,
    'exact_role_phase_request',
    requestValid,
    'Request Role Phase exacto y fingerprint válido.',
    'Request Role Phase no coincide con el payload autorizado.',
  );

  const requestGeneratedMs =
    validDateMs(
      request.generatedAt,
    );

  const requestTimeValid =
    requestGeneratedMs !==
      null &&
    requestGeneratedMs <=
      nowMs;

  addCheck(
    checks,
    'request_time',
    requestTimeValid,
    'Request no está fechado en el futuro.',
    'Request generatedAt inválido o futuro.',
  );

  const block =
    checks.filter(
      check =>
        check.status ===
          'block',
    ).length;

  const pass =
    checks.length -
    block;

  return {
    schemaVersion: 1,

    verifiedAt:
      now.toISOString(),

    status:
      block ===
        0
        ? 'valid'
        : 'blocked',

    checks,

    requestVerification,

    summary: {
      pass,

      block,

      valid:
        block ===
        0,
    },

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  };
}

export async function claimRolePhaseDurableSingleOperationAuthorization(
  options: {
    directory:
      string;

    session:
      RolePhaseExecutionSessionView;

    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;

    now?:
      Date;
  },
): Promise<
  RolePhaseDurableAuthorizationClaimResult
> {
  const now =
    options.now ??
    new Date();

  /*
   * Validación COMPLETA antes de tocar filesystem.
   */
  const verification =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session:
        options.session,

      plan:
        options.plan,

      request:
        options.request,

      now,
    });

  if (
    verification.status !==
      'valid' ||
    !verification.summary
      .valid
  ) {
    return {
      schemaVersion: 1,

      status:
        'blocked',

      blockReason:
        'validation_failed',

      verification,

      claim:
        null,

      markerPath:
        null,

      claimed:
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

  const withoutFingerprint:
    ClaimFingerprintInput = {
    schemaVersion: 1,

    fingerprintVersion: 1,

    sessionId:
      options.session
        .sessionId,

    guildId:
      options.request
        .guildId,

    gateFingerprint:
      options.session
        .gateFingerprint,

    gateEnvelopeFingerprint:
      options.session
        .gateEnvelopeFingerprint,

    provenanceFingerprint:
      options.session
        .provenanceFingerprint,

    approvalReceiptId:
      options.session
        .approvalReceiptId,

    rolePhasePlanFingerprint:
      options.plan
        .planFingerprint,

    operationId:
      options.request
        .operationId,

    blueprintId:
      options.request
        .blueprintId,

    requestFingerprint:
      options.request
        .requestFingerprint,

    sourceSnapshotCapturedAt:
      options.session
        .source
        .snapshotCapturedAt,

    receiptExpiresAt:
      options.session
        .source
        .receiptExpiresAt,

    claimedAt:
      now.toISOString(),

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  };

  const claim:
    RolePhaseDurableSingleOperationClaim = {
    ...withoutFingerprint,

    claimFingerprint:
      createRolePhaseDurableSingleOperationClaimFingerprint(
        withoutFingerprint,
      ),
  };

  /*
   * Session ID está validado como 24 hex antes
   * de utilizarlo como nombre de archivo.
   */
  await mkdir(
    options.directory,
    {
      recursive:
        true,
    },
  );

  const markerPath =
    path.join(
      options.directory,
      `${claim.sessionId}.json`,
    );

  let handle:
    Awaited<
      ReturnType<
        typeof open
      >
    > |
    null =
    null;

  try {
    /*
     * wx = create exclusively.
     *
     * Un archivo existente significa:
     * - esta Session ya consumió su oportunidad;
     * - no se sobrescribe;
     * - no se reabre para retry;
     * - no se cambia de operación.
     */
    handle =
      await open(
        markerPath,
        'wx',
        0o600,
      );

    await handle.writeFile(
      JSON.stringify(
        claim,
        null,
        2,
      ) + '\n',
      'utf8',
    );

    /*
     * El claim debe llegar al almacenamiento
     * antes de considerarse adquirido.
     */
    await handle.sync();
  } catch (
    error
  ) {
    const code =
      (
        error as
          NodeJS.ErrnoException
      ).code;

    if (
      code ===
        'EEXIST'
    ) {
      return {
        schemaVersion: 1,

        status:
          'blocked',

        blockReason:
          'already_claimed',

        verification,

        claim:
          null,

        markerPath,

        claimed:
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

    throw error;
  } finally {
    await handle?.close();
  }

  return {
    schemaVersion: 1,

    status:
      'claimed',

    blockReason:
      null,

    verification,

    claim,

    markerPath,

    claimed:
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
