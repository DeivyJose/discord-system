import type {
  RolePhaseLiveAuthorizationPackage,
  RolePhaseLiveAuthorizationPackageBuildResult,
  RolePhaseLiveAuthorizationPackageVerification,
} from './rolePhaseLiveAuthorizationPackageTypes.js';

export type RolePhaseOneShotRealRunnerSkeletonStatus =
  | 'stopped_build_disabled'
  | 'blocked_before_stop';

export type RolePhaseOneShotRealRunnerSkeletonBlockReason =
  | 'authorization_package_blocked'
  | 'authorization_package_verification_failed';

export interface RolePhaseOneShotRealRunnerSkeletonBindings {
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
}

export interface RolePhaseOneShotRealRunnerSkeletonReport {
  schemaVersion: 1;

  fingerprintVersion: 1;

  mode:
    'role_phase_one_shot_real_runner_skeleton_build_disabled';

  generatedAt: string;

  status:
    RolePhaseOneShotRealRunnerSkeletonStatus;

  blockReason:
    RolePhaseOneShotRealRunnerSkeletonBlockReason |
    null;

  packageBuildStatus:
    RolePhaseLiveAuthorizationPackageBuildResult['status'];

  packageBlockReason:
    RolePhaseLiveAuthorizationPackageBuildResult['blockReason'];

  filesystemClaimVerified: boolean;

  packageMaterialized: boolean;

  authorizationPackagePath:
    string |
    null;

  bindings:
    RolePhaseOneShotRealRunnerSkeletonBindings |
    null;

  capabilities: {
    authorizationPackageConstructed: boolean;

    authorizationPackageVerified: boolean;

    tokenRead: false;

    environmentRead: false;

    connectionAttempted: false;

    gatewayConstructed: false;

    transportConstructed: false;

    actionTimeStarted: false;

    transportAttempts: 0;

    mutationCalls: 0;
  };

  controls: {
    singleOperation: true;

    mandatoryStop: true;

    retryAllowed: false;

    rollbackAllowed: false;

    continuationAllowed: false;

    buildEnabled: false;

    executionAllowed: false;

    realTransportAllowed: false;

    exitCode: 2;
  };

  reportFingerprint: string;
}

export interface RolePhaseOneShotRealRunnerSkeletonResult {
  schemaVersion: 1;

  status:
    RolePhaseOneShotRealRunnerSkeletonStatus;

  packageBuild:
    RolePhaseLiveAuthorizationPackageBuildResult;

  packageVerification:
    RolePhaseLiveAuthorizationPackageVerification |
    null;

  authorizationPackage:
    RolePhaseLiveAuthorizationPackage |
    null;

  authorizationPackagePath:
    string |
    null;

  reportPath: string;

  report:
    RolePhaseOneShotRealRunnerSkeletonReport;

  buildEnabled: false;

  connectionAttempted: false;

  transportAttempts: 0;

  mutationCalls: 0;

  executionAllowed: false;

  realTransportAllowed: false;

  exitCode: 2;
}
