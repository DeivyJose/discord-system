import type {
  DiscordGuildSnapshot,
} from '../inspector/types.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

export type RolePhaseActionTimeCheckStatus =
  | 'pass'
  | 'block';

export interface RolePhaseActionTimeCheck {
  id: string;

  status:
    RolePhaseActionTimeCheckStatus;

  details: string;
}

export interface RolePhaseActionTimeAuthorizationContext {
  schemaVersion: 1;

  guildId: string;

  operationId: string;

  blueprintId: string;

  requestFingerprint: string;

  rolePhasePlanFingerprint: string;

  pre1CapturedAt: string;

  pre1StructureFingerprint: string;

  executionAllowed: false;
}

export interface RolePhaseActionTimeChallenge {
  schemaVersion: 1;

  phrase: string;

  nonce: string;

  issuedAt: string;

  expiresAt: string;

  executionAllowed: false;
}

export interface RolePhaseHumanAuthorizationArtifact {
  schemaVersion: 1;

  authorized: true;

  guildId: string;

  operationId: string;

  blueprintId: string;

  requestFingerprint: string;

  rolePhasePlanFingerprint: string;

  pre1CapturedAt: string;

  pre1StructureFingerprint: string;

  challengeIssuedAt: string;

  challengeExpiresAt: string;

  executionAllowed: false;

  realTransportAllowed: false;
}

export interface RolePhaseActionTimeAuthorizationIO {
  readonly inputIsTTY: boolean;

  readonly outputIsTTY: boolean;

  write(
    value: string,
  ): void;

  readLine(
    prompt: string,
  ): Promise<string>;
}

export interface RolePhaseActionTimeSnapshotProvider {
  capture():
    Promise<
      DiscordGuildSnapshot
    >;
}

export interface RolePhaseActionTimeHumanAuthorizer {
  authorize(
    context:
      RolePhaseActionTimeAuthorizationContext,
  ): Promise<
    RolePhaseHumanAuthorizationArtifact |
    null
  >;

  isConsumed():
    boolean;

  getAttempts():
    number;
}

export type RolePhaseActionTimeFailureStage =
  | 'request_preflight'
  | 'pre1_snapshot'
  | 'human_authorization'
  | 'pre2_snapshot'
  | 'post_authorization_guard';

export interface RolePhaseActionTimeAuthorizationResult {
  schemaVersion: 1;

  status:
    | 'authorized_local'
    | 'blocked';

  authorized: boolean;

  checks:
    RolePhaseActionTimeCheck[];

  request:
    RolePhaseRealTransportRequest;

  authorization:
    RolePhaseHumanAuthorizationArtifact |
    null;

  pre1CapturedAt:
    string |
    null;

  pre2CapturedAt:
    string |
    null;

  pre1StructureFingerprint:
    string |
    null;

  pre2StructureFingerprint:
    string |
    null;

  humanAuthorizationAttempts:
    number;

  transportCalls: 0;

  mutationCalls: 0;

  failureStage:
    RolePhaseActionTimeFailureStage |
    null;

  executionAllowed: false;

  realTransportAllowed: false;
}
