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
  verifyRolePhaseDurableSingleOperationAuthorization,
  verifyRolePhaseDurableSingleOperationClaim,
} from './rolePhaseDurableSingleOperationAuthorization.js';

import type {
  RolePhaseDurableSingleOperationClaim,
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import {
  verifyRolePhaseLiveAuthorizationPackage,
} from './rolePhaseLiveAuthorizationPackage.js';

import type {
  RolePhaseLiveAuthorizationPackage,
} from './rolePhaseLiveAuthorizationPackageTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhaseDurableRealRunAttemptClaim,
  RolePhaseDurableRealRunAttemptClaimResult,
} from './rolePhaseDurableRealRunAttemptClaimTypes.js';

const ATTEMPT_CLAIM_DOMAIN =
  'the-clock:role-phase-durable-real-run-attempt-claim:v1';

const HEX_24 =
  /^[a-f0-9]{24}$/i;

const HEX_64 =
  /^[a-f0-9]{64}$/i;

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

function validDateMs(
  value:
    string,
): number | null {
  const milliseconds =
    new Date(
      value,
    ).getTime();

  return Number.isFinite(
    milliseconds,
  )
    ? milliseconds
    : null;
}

type AttemptClaimWithoutFingerprint =
  Omit<
    RolePhaseDurableRealRunAttemptClaim,
    'attemptClaimFingerprint'
  >;

export function createRolePhaseDurableRealRunAttemptClaimFingerprint(
  input:
    AttemptClaimWithoutFingerprint,
): string {
  return sha256(
    [
      ATTEMPT_CLAIM_DOMAIN,
      JSON.stringify(
        input,
      ),
    ].join(
      '\n',
    ),
  );
}

function withoutFingerprint(
  claim:
    RolePhaseDurableRealRunAttemptClaim,
): AttemptClaimWithoutFingerprint {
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

    durableAuthorizationClaimFingerprint:
      claim.durableAuthorizationClaimFingerprint,

    rolePhasePlanFingerprint:
      claim.rolePhasePlanFingerprint,

    operationId:
      claim.operationId,

    blueprintId:
      claim.blueprintId,

    requestFingerprint:
      claim.requestFingerprint,

    liveAuthorizationPackageFingerprint:
      claim.liveAuthorizationPackageFingerprint,

    authorizationPackageGeneratedAt:
      claim.authorizationPackageGeneratedAt,

    sourceSnapshotCapturedAt:
      claim.sourceSnapshotCapturedAt,

    receiptExpiresAt:
      claim.receiptExpiresAt,

    attemptClaimedAt:
      claim.attemptClaimedAt,

    controls: {
      singleOperation:
        true,

      retryAllowed:
        false,

      rollbackAllowed:
        false,

      continuationAllowed:
        false,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    },
  };
}

/*
 * Verifica integridad y binding exacto del marker.
 *
 * La freshness vigente del package se valida por separado,
 * inmediatamente ANTES de adquirir el marker.
 */
export function verifyRolePhaseDurableRealRunAttemptClaim(
  claim:
    RolePhaseDurableRealRunAttemptClaim,

  expected: {
    session:
      RolePhaseExecutionSessionView;

    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;

    authorizationClaim:
      RolePhaseDurableSingleOperationClaim;

    authorizationPackage:
      RolePhaseLiveAuthorizationPackage;
  },
): boolean {
  const expectedFingerprint =
    createRolePhaseDurableRealRunAttemptClaimFingerprint(
      withoutFingerprint(
        claim,
      ),
    );

  const sourceSnapshotMs =
    validDateMs(
      claim.sourceSnapshotCapturedAt,
    );

  const authorizationClaimedMs =
    validDateMs(
      expected.authorizationClaim
        .claimedAt,
    );

  const packageGeneratedMs =
    validDateMs(
      claim.authorizationPackageGeneratedAt,
    );

  const attemptClaimedMs =
    validDateMs(
      claim.attemptClaimedAt,
    );

  const receiptExpiresMs =
    validDateMs(
      claim.receiptExpiresAt,
    );

  const chronologyValid =
    sourceSnapshotMs !==
      null &&
    authorizationClaimedMs !==
      null &&
    packageGeneratedMs !==
      null &&
    attemptClaimedMs !==
      null &&
    receiptExpiresMs !==
      null &&
    sourceSnapshotMs <=
      authorizationClaimedMs &&
    authorizationClaimedMs <=
      packageGeneratedMs &&
    packageGeneratedMs <=
      attemptClaimedMs &&
    attemptClaimedMs <
      receiptExpiresMs;

  const authorizationClaimValid =
    verifyRolePhaseDurableSingleOperationClaim(
      expected.authorizationClaim,
      {
        session:
          expected.session,

        plan:
          expected.plan,

        request:
          expected.request,
      },
    );

  const packageBindingsValid =
    expected.authorizationPackage
      .sessionId ===
      expected.session.sessionId &&
    expected.authorizationPackage
      .guildId ===
      expected.request.guildId &&
    expected.authorizationPackage
      .gateFingerprint ===
      expected.session.gateFingerprint &&
    expected.authorizationPackage
      .gateEnvelopeFingerprint ===
      expected.session
        .gateEnvelopeFingerprint &&
    expected.authorizationPackage
      .provenanceFingerprint ===
      expected.session
        .provenanceFingerprint &&
    expected.authorizationPackage
      .approvalReceiptId ===
      expected.session
        .approvalReceiptId &&
    expected.authorizationPackage
      .durableClaimFingerprint ===
      expected.authorizationClaim
        .claimFingerprint &&
    expected.authorizationPackage
      .rolePhasePlanFingerprint ===
      expected.plan.planFingerprint &&
    expected.authorizationPackage
      .operationId ===
      expected.request.operationId &&
    expected.authorizationPackage
      .blueprintId ===
      expected.request.blueprintId &&
    expected.authorizationPackage
      .requestFingerprint ===
      expected.request
        .requestFingerprint &&
    expected.authorizationPackage
      .sourceSnapshotCapturedAt ===
      expected.session.source
        .snapshotCapturedAt &&
    expected.authorizationPackage
      .receiptExpiresAt ===
      expected.session.source
        .receiptExpiresAt &&
    expected.authorizationPackage
      .controls
      .singleOperation ===
      true &&
    expected.authorizationPackage
      .controls
      .continuationAllowed ===
      false &&
    expected.authorizationPackage
      .controls
      .buildEnabled ===
      false &&
    expected.authorizationPackage
      .controls
      .executionAllowed ===
      false &&
    expected.authorizationPackage
      .controls
      .realTransportAllowed ===
      false;

  return (
    claim.schemaVersion ===
      1 &&
    claim.fingerprintVersion ===
      1 &&
    HEX_24.test(
      claim.sessionId,
    ) &&
    HEX_24.test(
      claim.approvalReceiptId,
    ) &&
    HEX_64.test(
      claim.gateFingerprint,
    ) &&
    HEX_64.test(
      claim.gateEnvelopeFingerprint,
    ) &&
    HEX_64.test(
      claim.provenanceFingerprint,
    ) &&
    HEX_64.test(
      claim.durableAuthorizationClaimFingerprint,
    ) &&
    HEX_64.test(
      claim.rolePhasePlanFingerprint,
    ) &&
    HEX_64.test(
      claim.requestFingerprint,
    ) &&
    HEX_64.test(
      claim.liveAuthorizationPackageFingerprint,
    ) &&
    HEX_64.test(
      claim.attemptClaimFingerprint,
    ) &&
    safeHashEqual(
      claim.attemptClaimFingerprint,
      expectedFingerprint,
    ) &&
    claim.controls
      .singleOperation ===
      true &&
    claim.controls
      .retryAllowed ===
      false &&
    claim.controls
      .rollbackAllowed ===
      false &&
    claim.controls
      .continuationAllowed ===
      false &&
    claim.controls
      .executionAllowed ===
      false &&
    claim.controls
      .realTransportAllowed ===
      false &&
    authorizationClaimValid &&
    packageBindingsValid &&
    chronologyValid &&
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
    claim.durableAuthorizationClaimFingerprint ===
      expected.authorizationClaim
        .claimFingerprint &&
    claim.rolePhasePlanFingerprint ===
      expected.plan.planFingerprint &&
    claim.operationId ===
      expected.request.operationId &&
    claim.blueprintId ===
      expected.request.blueprintId &&
    claim.requestFingerprint ===
      expected.request
        .requestFingerprint &&
    claim.liveAuthorizationPackageFingerprint ===
      expected.authorizationPackage
        .packageFingerprint &&
    claim.authorizationPackageGeneratedAt ===
      expected.authorizationPackage
        .generatedAt &&
    claim.sourceSnapshotCapturedAt ===
      expected.session.source
        .snapshotCapturedAt &&
    claim.receiptExpiresAt ===
      expected.session.source
        .receiptExpiresAt
  );
}

export async function claimRolePhaseDurableRealRunAttempt(
  options: {
    attemptsDirectory:
      string;

    session:
      RolePhaseExecutionSessionView;

    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;

    authorizationClaim:
      RolePhaseDurableSingleOperationClaim;

    authorizationPackage:
      RolePhaseLiveAuthorizationPackage;

    now?:
      Date;
  },
): Promise<
  RolePhaseDurableRealRunAttemptClaimResult
> {
  const now =
    options.now ??
    new Date();

  /*
   * Sellamos todas las entradas antes de cualquier await.
   */
  const session =
    structuredClone(
      options.session,
    );

  const plan =
    structuredClone(
      options.plan,
    );

  const request =
    structuredClone(
      options.request,
    );

  const authorizationClaim =
    structuredClone(
      options.authorizationClaim,
    );

  const authorizationPackage =
    structuredClone(
      options.authorizationPackage,
    );

  /*
   * ======================================================
   * 1. REVALIDAR AUTORIZACIÓN ACTUAL
   * ======================================================
   *
   * Un package creado previamente NO congela freshness.
   */
  const authorizationVerification =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session,

      plan,

      request,

      now,
    });

  /*
   * ======================================================
   * 2. REVALIDAR PACKAGE ACTUAL
   * ======================================================
   */
  const packageVerification =
    verifyRolePhaseLiveAuthorizationPackage({
      package:
        authorizationPackage,

      session,

      plan,

      request,

      claim:
        authorizationClaim,

      now,
    });

  if (
    authorizationVerification.status !==
      'valid' ||
    !authorizationVerification
      .summary
      .valid
  ) {
    return {
      schemaVersion:
        1,

      status:
        'blocked',

      blockReason:
        'authorization_validation_failed',

      authorizationVerification,

      packageVerification,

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

  if (
    packageVerification.status !==
      'valid' ||
    !packageVerification
      .summary
      .valid
  ) {
    return {
      schemaVersion:
        1,

      status:
        'blocked',

      blockReason:
        'package_validation_failed',

      authorizationVerification,

      packageVerification,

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

  /*
   * ======================================================
   * 3. CONSTRUIR CLAIM EXACTO
   * ======================================================
   */
  const withoutAttemptFingerprint:
    AttemptClaimWithoutFingerprint = {
    schemaVersion:
      1,

    fingerprintVersion:
      1,

    sessionId:
      session.sessionId,

    guildId:
      request.guildId,

    gateFingerprint:
      session.gateFingerprint,

    gateEnvelopeFingerprint:
      session
        .gateEnvelopeFingerprint,

    provenanceFingerprint:
      session
        .provenanceFingerprint,

    approvalReceiptId:
      session
        .approvalReceiptId,

    durableAuthorizationClaimFingerprint:
      authorizationClaim
        .claimFingerprint,

    rolePhasePlanFingerprint:
      plan.planFingerprint,

    operationId:
      request.operationId,

    blueprintId:
      request.blueprintId,

    requestFingerprint:
      request.requestFingerprint,

    liveAuthorizationPackageFingerprint:
      authorizationPackage
        .packageFingerprint,

    authorizationPackageGeneratedAt:
      authorizationPackage
        .generatedAt,

    sourceSnapshotCapturedAt:
      session.source
        .snapshotCapturedAt,

    receiptExpiresAt:
      session.source
        .receiptExpiresAt,

    attemptClaimedAt:
      now.toISOString(),

    controls: {
      singleOperation:
        true,

      retryAllowed:
        false,

      rollbackAllowed:
        false,

      continuationAllowed:
        false,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    },
  };

  const claim:
    RolePhaseDurableRealRunAttemptClaim = {
    ...withoutAttemptFingerprint,

    attemptClaimFingerprint:
      createRolePhaseDurableRealRunAttemptClaimFingerprint(
        withoutAttemptFingerprint,
      ),
  };

  /*
   * Comprobación local final ANTES de filesystem.
   */
  if (
    !verifyRolePhaseDurableRealRunAttemptClaim(
      claim,
      {
        session,

        plan,

        request,

        authorizationClaim,

        authorizationPackage,
      },
    )
  ) {
    return {
      schemaVersion:
        1,

      status:
        'blocked',

      blockReason:
        'package_validation_failed',

      authorizationVerification,

      packageVerification,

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

  /*
   * ======================================================
   * 4. FILESYSTEM — SOLO DESPUÉS DE TODA VALIDACIÓN
   * ======================================================
   */
  await mkdir(
    options.attemptsDirectory,
    {
      recursive:
        true,
    },
  );

  const markerPath =
    path.join(
      options.attemptsDirectory,
      `${session.sessionId}.json`,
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
     * wx:
     * - creación exclusiva;
     * - nunca sobrescribe;
     * - un marker existente consume la oportunidad.
     *
     * 0600:
     * - solo el usuario propietario puede leer/escribir.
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
     * El intento no se considera adquirido hasta
     * sincronizar el contenido del marker.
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
        schemaVersion:
          1,

        status:
          'blocked',

        blockReason:
          'already_claimed',

        authorizationVerification,

        packageVerification,

        claim:
          null,

        markerPath,

        claimAcquiredThisRun:
          false,

        /*
         * Fail closed:
         * un marker ya existente significa que la
         * oportunidad de esta Session ya fue gastada.
         */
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

    throw error;
  } finally {
    await handle?.close();
  }

  return {
    schemaVersion:
      1,

    status:
      'claimed',

    blockReason:
      null,

    authorizationVerification,

    packageVerification,

    claim,

    markerPath,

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
