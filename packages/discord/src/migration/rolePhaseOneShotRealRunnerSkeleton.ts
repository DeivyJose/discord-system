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
  createRolePhaseLiveAuthorizationPackage,
  verifyRolePhaseLiveAuthorizationPackage,
} from './rolePhaseLiveAuthorizationPackage.js';

import type {
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  RolePhaseOneShotRealRunnerSkeletonBindings,
  RolePhaseOneShotRealRunnerSkeletonReport,
  RolePhaseOneShotRealRunnerSkeletonResult,
} from './rolePhaseOneShotRealRunnerSkeletonTypes.js';

export const ROLE_PHASE_ONE_SHOT_REAL_RUNNER_BUILD_ENABLED =
  false as const;

const REPORT_DOMAIN =
  'the-clock:role-phase-one-shot-real-runner-skeleton:v1';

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

type ReportWithoutFingerprint =
  Omit<
    RolePhaseOneShotRealRunnerSkeletonReport,
    'reportFingerprint'
  >;

export function createRolePhaseOneShotRealRunnerSkeletonReportFingerprint(
  report:
    ReportWithoutFingerprint,
): string {
  return sha256(
    [
      REPORT_DOMAIN,
      JSON.stringify(
        report,
      ),
    ].join(
      '\n',
    ),
  );
}

export function verifyRolePhaseOneShotRealRunnerSkeletonReport(
  report:
    RolePhaseOneShotRealRunnerSkeletonReport,
): boolean {
  const {
    reportFingerprint,
    ...withoutFingerprint
  } =
    report;

  return (
    report.schemaVersion ===
      1 &&
    report.fingerprintVersion ===
      1 &&
    report.mode ===
      'role_phase_one_shot_real_runner_skeleton_build_disabled' &&
    report.controls
      .singleOperation ===
      true &&
    report.controls
      .mandatoryStop ===
      true &&
    report.controls
      .retryAllowed ===
      false &&
    report.controls
      .rollbackAllowed ===
      false &&
    report.controls
      .continuationAllowed ===
      false &&
    report.controls
      .buildEnabled ===
      false &&
    report.controls
      .executionAllowed ===
      false &&
    report.controls
      .realTransportAllowed ===
      false &&
    report.controls
      .exitCode ===
      2 &&
    report.capabilities
      .tokenRead ===
      false &&
    report.capabilities
      .environmentRead ===
      false &&
    report.capabilities
      .connectionAttempted ===
      false &&
    report.capabilities
      .gatewayConstructed ===
      false &&
    report.capabilities
      .transportConstructed ===
      false &&
    report.capabilities
      .actionTimeStarted ===
      false &&
    report.capabilities
      .transportAttempts ===
      0 &&
    report.capabilities
      .mutationCalls ===
      0 &&
    safeHashEqual(
      reportFingerprint,
      createRolePhaseOneShotRealRunnerSkeletonReportFingerprint(
        withoutFingerprint,
      ),
    )
  );
}

async function writeDurableJson(
  filePath:
    string,

  value:
    unknown,
): Promise<void> {
  await mkdir(
    path.dirname(
      filePath,
    ),
    {
      recursive:
        true,
    },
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
    handle =
      await open(
        filePath,
        'w',
        0o600,
      );

    await handle.writeFile(
      JSON.stringify(
        value,
        null,
        2,
      ) + '\n',
      'utf8',
    );

    await handle.sync();
  } finally {
    await handle?.close();
  }
}

function bindingsFromPackage(
  value: {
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

    packageFingerprint: string;
  },
): RolePhaseOneShotRealRunnerSkeletonBindings {
  return {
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

    packageFingerprint:
      value.packageFingerprint,
  };
}

export async function runRolePhaseOneShotRealRunnerSkeleton(
  options: {
    claimsDirectory:
      string;

    outputDirectory:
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
  RolePhaseOneShotRealRunnerSkeletonResult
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
   * El skeleton solamente construye y verifica
   * la unidad de autorización local.
   */
  const packageBuild =
    await createRolePhaseLiveAuthorizationPackage({
      claimsDirectory:
        options.claimsDirectory,

      session,

      plan,

      request,

      now,
    });

  let packageVerification:
    ReturnType<
      typeof verifyRolePhaseLiveAuthorizationPackage
    > |
    null =
    null;

  let authorizationPackage =
    packageBuild.package;

  let authorizationPackagePath:
    string |
    null =
    null;

  let packageVerified =
    false;

  if (
    packageBuild.status ===
      'ready_build_disabled' &&
    packageBuild.package &&
    packageBuild.persistedClaim
  ) {
    packageVerification =
      verifyRolePhaseLiveAuthorizationPackage({
        package:
          packageBuild.package,

        session,

        plan,

        request,

        claim:
          packageBuild.persistedClaim,

        now,
      });

    packageVerified =
      packageVerification.status ===
        'valid' &&
      packageVerification.summary
        .valid;

    if (
      packageVerified
    ) {
      authorizationPackagePath =
        path.join(
          options.outputDirectory,
          'packages',
          `${session.sessionId}.json`,
        );

      await writeDurableJson(
        authorizationPackagePath,
        packageBuild.package,
      );
    } else {
      authorizationPackage =
        null;
    }
  }

  const stoppedBuildDisabled =
    packageBuild.status ===
      'ready_build_disabled' &&
    packageVerified &&
    authorizationPackage !==
      null;

  const status =
    stoppedBuildDisabled
      ? 'stopped_build_disabled' as const
      : 'blocked_before_stop' as const;

  const blockReason =
    stoppedBuildDisabled
      ? null
      : (
          packageBuild.status ===
            'blocked'
            ? 'authorization_package_blocked' as const
            : 'authorization_package_verification_failed' as const
        );

  const bindings =
    stoppedBuildDisabled &&
    authorizationPackage
      ? bindingsFromPackage(
          authorizationPackage,
        )
      : null;

  const reportWithoutFingerprint:
    ReportWithoutFingerprint = {
    schemaVersion:
      1,

    fingerprintVersion:
      1,

    mode:
      'role_phase_one_shot_real_runner_skeleton_build_disabled',

    generatedAt:
      now.toISOString(),

    status,

    blockReason,

    packageBuildStatus:
      packageBuild.status,

    packageBlockReason:
      packageBuild.blockReason,

    filesystemClaimVerified:
      packageBuild
        .filesystemClaimVerified,

    packageMaterialized:
      authorizationPackagePath !==
        null,

    authorizationPackagePath,

    bindings,

    capabilities: {
      authorizationPackageConstructed:
        packageBuild.package !==
        null,

      authorizationPackageVerified:
        packageVerified,

      tokenRead:
        false,

      environmentRead:
        false,

      connectionAttempted:
        false,

      gatewayConstructed:
        false,

      transportConstructed:
        false,

      actionTimeStarted:
        false,

      transportAttempts:
        0,

      mutationCalls:
        0,
    },

    controls: {
      singleOperation:
        true,

      mandatoryStop:
        true,

      retryAllowed:
        false,

      rollbackAllowed:
        false,

      continuationAllowed:
        false,

      buildEnabled:
        false,

      executionAllowed:
        false,

      realTransportAllowed:
        false,

      exitCode:
        2,
    },
  };

  const report:
    RolePhaseOneShotRealRunnerSkeletonReport = {
    ...reportWithoutFingerprint,

    reportFingerprint:
      createRolePhaseOneShotRealRunnerSkeletonReportFingerprint(
        reportWithoutFingerprint,
      ),
  };

  const reportPath =
    path.join(
      options.outputDirectory,
      'latest.json',
    );

  await writeDurableJson(
    reportPath,
    report,
  );

  return {
    schemaVersion:
      1,

    status,

    packageBuild,

    packageVerification,

    authorizationPackage:
      stoppedBuildDisabled
        ? authorizationPackage
        : null,

    authorizationPackagePath:
      stoppedBuildDisabled
        ? authorizationPackagePath
        : null,

    reportPath,

    report,

    buildEnabled:
      ROLE_PHASE_ONE_SHOT_REAL_RUNNER_BUILD_ENABLED,

    connectionAttempted:
      false,

    transportAttempts:
      0,

    mutationCalls:
      0,

    executionAllowed:
      false,

    realTransportAllowed:
      false,

    exitCode:
      2,
  };
}
