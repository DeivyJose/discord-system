import {
  createHash,
  timingSafeEqual,
} from 'node:crypto';

import {
  readFile,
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

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhaseLiveAuthorizationPackage,
  RolePhaseLiveAuthorizationPackageBuildResult,
  RolePhaseLiveAuthorizationPackageCheck,
  RolePhaseLiveAuthorizationPackageVerification,
} from './rolePhaseLiveAuthorizationPackageTypes.js';

export const ROLE_PHASE_LIVE_AUTHORIZATION_PACKAGE_BUILD_ENABLED =
  false as const;

const PACKAGE_DOMAIN =
  'the-clock:role-phase-live-authorization-package:v1';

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

function isRecord(
  value:
    unknown,
): value is Record<
  string,
  unknown
> {
  return (
    typeof value ===
      'object' &&
    value !==
      null &&
    !Array.isArray(
      value,
    )
  );
}

function looksLikePersistedClaim(
  value:
    unknown,
): value is RolePhaseDurableSingleOperationClaim {
  if (
    !isRecord(
      value,
    )
  ) {
    return false;
  }

  return (
    value.schemaVersion ===
      1 &&
    value.fingerprintVersion ===
      1 &&
    typeof value.sessionId ===
      'string' &&
    typeof value.guildId ===
      'string' &&
    typeof value.gateFingerprint ===
      'string' &&
    typeof value.gateEnvelopeFingerprint ===
      'string' &&
    typeof value.provenanceFingerprint ===
      'string' &&
    typeof value.approvalReceiptId ===
      'string' &&
    typeof value.rolePhasePlanFingerprint ===
      'string' &&
    typeof value.operationId ===
      'string' &&
    typeof value.blueprintId ===
      'string' &&
    typeof value.requestFingerprint ===
      'string' &&
    typeof value.sourceSnapshotCapturedAt ===
      'string' &&
    typeof value.receiptExpiresAt ===
      'string' &&
    typeof value.claimedAt ===
      'string' &&
    typeof value.claimFingerprint ===
      'string' &&
    value.executionAllowed ===
      false &&
    value.realTransportAllowed ===
      false
  );
}

interface PackageFingerprintInput {
  schemaVersion: 1;

  fingerprintVersion: 1;

  generatedAt: string;

  sessionId: string;

  guildId: string;

  gateFingerprint: string;

  gateEnvelopeFingerprint: string;

  provenanceFingerprint: string;

  approvalReceiptId: string;

  durableClaimFingerprint: string;

  rolePhasePlanFingerprint: string;

  operationId: string;

  blueprintId: string;

  requestFingerprint: string;

  sourceSnapshotCapturedAt: string;

  receiptExpiresAt: string;

  durableClaimedAt: string;

  controls: {
    singleOperation: true;

    continuationAllowed: false;

    buildEnabled: false;

    executionAllowed: false;

    realTransportAllowed: false;
  };
}

export function createRolePhaseLiveAuthorizationPackageFingerprint(
  input:
    PackageFingerprintInput,
): string {
  return sha256(
    [
      PACKAGE_DOMAIN,
      JSON.stringify(
        input,
      ),
    ].join(
      '\n',
    ),
  );
}

function withoutFingerprint(
  value:
    RolePhaseLiveAuthorizationPackage,
): PackageFingerprintInput {
  return {
    schemaVersion:
      value.schemaVersion,

    fingerprintVersion:
      value.fingerprintVersion,

    generatedAt:
      value.generatedAt,

    sessionId:
      value.sessionId,

    guildId:
      value.guildId,

    gateFingerprint:
      value.gateFingerprint,

    gateEnvelopeFingerprint:
      value.gateEnvelopeFingerprint,

    provenanceFingerprint:
      value.provenanceFingerprint,

    approvalReceiptId:
      value.approvalReceiptId,

    durableClaimFingerprint:
      value.durableClaimFingerprint,

    rolePhasePlanFingerprint:
      value.rolePhasePlanFingerprint,

    operationId:
      value.operationId,

    blueprintId:
      value.blueprintId,

    requestFingerprint:
      value.requestFingerprint,

    sourceSnapshotCapturedAt:
      value.sourceSnapshotCapturedAt,

    receiptExpiresAt:
      value.receiptExpiresAt,

    durableClaimedAt:
      value.durableClaimedAt,

    controls: {
      singleOperation:
        true,

      continuationAllowed:
        false,

      buildEnabled:
        false,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    },
  };
}

function addCheck(
  checks:
    RolePhaseLiveAuthorizationPackageCheck[],

  id:
    string,

  condition:
    boolean,

  pass:
    string,

  block:
    string,
): void {
  checks.push({
    id,

    status:
      condition
        ? 'pass'
        : 'block',

    details:
      condition
        ? pass
        : block,
  });
}

export function verifyRolePhaseLiveAuthorizationPackage(
  options: {
    package:
      RolePhaseLiveAuthorizationPackage;

    session:
      RolePhaseExecutionSessionView;

    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;

    claim:
      RolePhaseDurableSingleOperationClaim;

    now?:
      Date;
  },
): RolePhaseLiveAuthorizationPackageVerification {
  const now =
    options.now ??
    new Date();

  const value =
    options.package;

  const checks:
    RolePhaseLiveAuthorizationPackageCheck[] =
    [];

  const fingerprintValid =
    safeHashEqual(
      value.packageFingerprint,
      createRolePhaseLiveAuthorizationPackageFingerprint(
        withoutFingerprint(
          value,
        ),
      ),
    );

  addCheck(
    checks,
    'package_fingerprint',
    fingerprintValid,
    'Package fingerprint íntegro.',
    'Package fingerprint inválido.',
  );

  const schemaValid =
    value.schemaVersion ===
      1 &&
    value.fingerprintVersion ===
      1;

  addCheck(
    checks,
    'package_schema',
    schemaValid,
    'Live Authorization Package schema v1.',
    'Schema de Live Authorization Package inválido.',
  );

  const boundariesValid =
    value.controls
      .singleOperation ===
      true &&
    value.controls
      .continuationAllowed ===
      false &&
    value.controls
      .buildEnabled ===
      false &&
    value.controls
      .executionAllowed ===
      false &&
    value.controls
      .realTransportAllowed ===
      false;

  addCheck(
    checks,
    'execution_boundaries',
    boundariesValid,
    'Package conserva todas las fronteras build-disabled.',
    'Una frontera de ejecución del Package fue alterada.',
  );

  const identityValid =
    value.sessionId ===
      options.session.sessionId &&
    value.guildId ===
      options.request.guildId &&
    value.gateFingerprint ===
      options.session.gateFingerprint &&
    value.gateEnvelopeFingerprint ===
      options.session
        .gateEnvelopeFingerprint &&
    value.provenanceFingerprint ===
      options.session
        .provenanceFingerprint &&
    value.approvalReceiptId ===
      options.session
        .approvalReceiptId;

  addCheck(
    checks,
    'session_binding',
    identityValid,
    'Package ligado exactamente a la Execution Session.',
    'Package no coincide con la Execution Session.',
  );

  const rolePhaseBindingValid =
    value.rolePhasePlanFingerprint ===
      options.plan.planFingerprint &&
    value.operationId ===
      options.request.operationId &&
    value.blueprintId ===
      options.request.blueprintId &&
    value.requestFingerprint ===
      options.request
        .requestFingerprint;

  addCheck(
    checks,
    'role_phase_binding',
    rolePhaseBindingValid,
    'Plan y request single-operation coinciden exactamente.',
    'Plan/request binding inválido.',
  );

  const claimBindingValid =
    value.durableClaimFingerprint ===
      options.claim
        .claimFingerprint &&
    value.durableClaimedAt ===
      options.claim.claimedAt &&
    value.sourceSnapshotCapturedAt ===
      options.claim
        .sourceSnapshotCapturedAt &&
    value.receiptExpiresAt ===
      options.claim
        .receiptExpiresAt &&
    verifyRolePhaseDurableSingleOperationClaim(
      options.claim,
      {
        session:
          options.session,

        plan:
          options.plan,

        request:
          options.request,
      },
    );

  addCheck(
    checks,
    'durable_claim_binding',
    claimBindingValid,
    'Package ligado al claim durable exacto.',
    'Claim durable no coincide con el Package.',
  );

  const nowMs =
    now.getTime();

  const generatedMs =
    validDateMs(
      value.generatedAt,
    );

  const claimMs =
    validDateMs(
      value.durableClaimedAt,
    );

  const snapshotMs =
    validDateMs(
      value.sourceSnapshotCapturedAt,
    );

  const receiptExpiresMs =
    validDateMs(
      value.receiptExpiresAt,
    );

  const chronologyValid =
    Number.isFinite(
      nowMs,
    ) &&
    generatedMs !==
      null &&
    claimMs !==
      null &&
    snapshotMs !==
      null &&
    receiptExpiresMs !==
      null &&
    snapshotMs <=
      claimMs &&
    claimMs <=
      generatedMs &&
    generatedMs <=
      nowMs &&
    nowMs <
      receiptExpiresMs;

  addCheck(
    checks,
    'authorization_chronology',
    chronologyValid,
    'Claim, Package y Receipt conservan cronología válida.',
    'Cronología de autorización inválida o Receipt vencido.',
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
    schemaVersion:
      1,

    verifiedAt:
      now.toISOString(),

    status:
      block ===
        0
        ? 'valid'
        : 'blocked',

    checks,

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

export async function createRolePhaseLiveAuthorizationPackage(
  options: {
    claimsDirectory:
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
  RolePhaseLiveAuthorizationPackageBuildResult
> {
  const now =
    options.now ??
    new Date();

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

  /*
   * Revalidar TODA la autorización actual.
   *
   * Un claim durable existente no convierte una
   * Session stale en una autorización vigente.
   */
  const authorizationVerification =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session,

      plan,

      request,

      now,
    });

  const markerPath =
    path.join(
      options.claimsDirectory,
      `${session.sessionId}.json`,
    );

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
        'authorization_invalid',

      authorizationVerification,

      persistedClaim:
        null,

      package:
        null,

      claimMarkerPath:
        markerPath,

      filesystemClaimVerified:
        false,

      buildEnabled:
        false,

      connectionAttempted:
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

  let raw:
    string;

  try {
    raw =
      await readFile(
        markerPath,
        'utf8',
      );
  } catch (
    error
  ) {
    const code =
      (
        error as
          NodeJS.ErrnoException
      ).code;

    return {
      schemaVersion:
        1,

      status:
        'blocked',

      blockReason:
        code ===
          'ENOENT'
          ? 'claim_marker_missing'
          : 'claim_marker_invalid',

      authorizationVerification,

      persistedClaim:
        null,

      package:
        null,

      claimMarkerPath:
        markerPath,

      filesystemClaimVerified:
        false,

      buildEnabled:
        false,

      connectionAttempted:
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

  let parsed:
    unknown;

  try {
    parsed =
      JSON.parse(
        raw,
      );
  } catch {
    return {
      schemaVersion:
        1,

      status:
        'blocked',

      blockReason:
        'claim_marker_invalid',

      authorizationVerification,

      persistedClaim:
        null,

      package:
        null,

      claimMarkerPath:
        markerPath,

      filesystemClaimVerified:
        false,

      buildEnabled:
        false,

      connectionAttempted:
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
    !looksLikePersistedClaim(
      parsed,
    )
  ) {
    return {
      schemaVersion:
        1,

      status:
        'blocked',

      blockReason:
        'claim_marker_invalid',

      authorizationVerification,

      persistedClaim:
        null,

      package:
        null,

      claimMarkerPath:
        markerPath,

      filesystemClaimVerified:
        false,

      buildEnabled:
        false,

      connectionAttempted:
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

  const claim =
    parsed;

  const claimMatches =
    verifyRolePhaseDurableSingleOperationClaim(
      claim,
      {
        session,

        plan,

        request,
      },
    );

  if (
    !claimMatches
  ) {
    return {
      schemaVersion:
        1,

      status:
        'blocked',

      blockReason:
        'claim_marker_mismatch',

      authorizationVerification,

      persistedClaim:
        claim,

      package:
        null,

      claimMarkerPath:
        markerPath,

      filesystemClaimVerified:
        false,

      buildEnabled:
        false,

      connectionAttempted:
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
   * El marker también debe tener cronología coherente.
   */
  const nowMs =
    now.getTime();

  const claimMs =
    validDateMs(
      claim.claimedAt,
    );

  const snapshotMs =
    validDateMs(
      claim.sourceSnapshotCapturedAt,
    );

  const receiptExpiresMs =
    validDateMs(
      claim.receiptExpiresAt,
    );

  const claimChronologyValid =
    Number.isFinite(
      nowMs,
    ) &&
    claimMs !==
      null &&
    snapshotMs !==
      null &&
    receiptExpiresMs !==
      null &&
    snapshotMs <=
      claimMs &&
    claimMs <=
      nowMs &&
    nowMs <
      receiptExpiresMs;

  if (
    !claimChronologyValid
  ) {
    return {
      schemaVersion:
        1,

      status:
        'blocked',

      blockReason:
        'claim_chronology_invalid',

      authorizationVerification,

      persistedClaim:
        claim,

      package:
        null,

      claimMarkerPath:
        markerPath,

      filesystemClaimVerified:
        true,

      buildEnabled:
        false,

      connectionAttempted:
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

  const packageWithoutFingerprint:
    PackageFingerprintInput = {
    schemaVersion:
      1,

    fingerprintVersion:
      1,

    generatedAt:
      now.toISOString(),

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

    durableClaimFingerprint:
      claim.claimFingerprint,

    rolePhasePlanFingerprint:
      plan.planFingerprint,

    operationId:
      request.operationId,

    blueprintId:
      request.blueprintId,

    requestFingerprint:
      request.requestFingerprint,

    sourceSnapshotCapturedAt:
      claim.sourceSnapshotCapturedAt,

    receiptExpiresAt:
      claim.receiptExpiresAt,

    durableClaimedAt:
      claim.claimedAt,

    controls: {
      singleOperation:
        true,

      continuationAllowed:
        false,

      buildEnabled:
        false,

      executionAllowed:
        false,

      realTransportAllowed:
        false,
    },
  };

  const resultPackage:
    RolePhaseLiveAuthorizationPackage = {
    ...packageWithoutFingerprint,

    packageFingerprint:
      createRolePhaseLiveAuthorizationPackageFingerprint(
        packageWithoutFingerprint,
      ),
  };

  const packageVerification =
    verifyRolePhaseLiveAuthorizationPackage({
      package:
        resultPackage,

      session,

      plan,

      request,

      claim,

      now,
    });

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
        'claim_marker_mismatch',

      authorizationVerification,

      persistedClaim:
        claim,

      package:
        null,

      claimMarkerPath:
        markerPath,

      filesystemClaimVerified:
        true,

      buildEnabled:
        false,

      connectionAttempted:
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

  return {
    schemaVersion:
      1,

    status:
      'ready_build_disabled',

    blockReason:
      null,

    authorizationVerification,

    persistedClaim:
      claim,

    package:
      resultPackage,

    claimMarkerPath:
      markerPath,

    filesystemClaimVerified:
      true,

    buildEnabled:
      ROLE_PHASE_LIVE_AUTHORIZATION_PACKAGE_BUILD_ENABLED,

    connectionAttempted:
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
