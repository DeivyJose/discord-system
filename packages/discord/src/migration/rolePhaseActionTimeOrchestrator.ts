import type {
  DiscordChannelSnapshot,
  DiscordGuildSnapshot,
  DiscordRoleSnapshot,
} from '../inspector/types.js';

import {
  runRolePhaseActionTimeAuthorization,
} from './rolePhaseActionTimeAuthorization.js';

import type {
  RolePhaseActionTimeHumanAuthorizer,
  RolePhaseActionTimeSnapshotProvider,
} from './rolePhaseActionTimeAuthorizationTypes.js';

import type {
  RolePhaseActionTimeOrchestratorCheck,
  RolePhaseActionTimeOrchestratorFailure,
  RolePhaseActionTimeOrchestratorResult,
  RolePhaseActionTimeOrchestratorStatus,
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

/**
 * Este módulo NO conoce:
 * - discord.js;
 * - Guild;
 * - Client;
 * - login;
 * - token;
 * - process.env;
 * - DiscordJsRolePhaseRoleGateway;
 * - retry;
 * - rollback.
 *
 * La capacidad se inyecta detrás de
 * RolePhaseActionTimeTransport.
 *
 * En este milestone solamente se prueba con
 * transporte + gateway locales/fake.
 */

function addCheck(
  checks:
    RolePhaseActionTimeOrchestratorCheck[],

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

function errorMessage(
  error:
    unknown,
): string {
  return error instanceof
    Error
    ? error.message
    : String(
        error,
      );
}

function exactJson(
  value:
    unknown,
): string {
  return JSON.stringify(
    value,
  );
}

function validDate(
  value:
    string,
): number | null {
  const parsed =
    new Date(
      value,
    ).getTime();

  return Number.isFinite(
    parsed,
  )
    ? parsed
    : null;
}

function canonicalExistingRoles(
  roles:
    DiscordRoleSnapshot[],
): string {
  return JSON.stringify(
    roles
      .map(
        role => ({
          id:
            role.id,

          name:
            role.name,

          color:
            role.color,

          hexColor:
            role.hexColor,

          hoist:
            role.hoist,

          mentionable:
            role.mentionable,

          managed:
            role.managed,

          permissions:
            [
              ...role.permissions,
            ].sort(),
        }),
      )
      .sort(
        (
          left,
          right,
        ) =>
          left.id.localeCompare(
            right.id,
          ),
      ),
  );
}

function canonicalChannels(
  channels:
    DiscordChannelSnapshot[],
): string {
  return JSON.stringify(
    channels
      .map(
        channel => ({
          id:
            channel.id,

          name:
            channel.name,

          type:
            channel.type,

          typeName:
            channel.typeName,

          parentId:
            channel.parentId,

          position:
            channel.position,

          topic:
            channel.topic,

          nsfw:
            channel.nsfw,

          userLimit:
            channel.userLimit,

          viewable:
            channel.viewable,

          permissionOverwrites:
            channel
              .permissionOverwrites
              .map(
                overwrite => ({
                  id:
                    overwrite.id,

                  type:
                    overwrite.type,

                  allow:
                    [
                      ...overwrite.allow,
                    ].sort(),

                  deny:
                    [
                      ...overwrite.deny,
                    ].sort(),
                }),
              )
              .sort(
                (
                  left,
                  right,
                ) =>
                  `${left.type}:${left.id}`
                    .localeCompare(
                      `${right.type}:${right.id}`,
                    ),
              ),
        }),
      )
      .sort(
        (
          left,
          right,
        ) =>
          left.id.localeCompare(
            right.id,
          ),
      ),
  );
}

class RecordingSnapshotProvider
implements RolePhaseActionTimeSnapshotProvider {
  readonly snapshots:
    DiscordGuildSnapshot[] =
    [];

  constructor(
    private readonly inner:
      RolePhaseActionTimeSnapshotProvider,
  ) {}

  async capture():
    Promise<
      DiscordGuildSnapshot
    > {
    const snapshot =
      await this.inner
        .capture();

    const cloned =
      structuredClone(
        snapshot,
      );

    this.snapshots.push(
      cloned,
    );

    return structuredClone(
      cloned,
    );
  }
}

function result(
  options: {
    status:
      RolePhaseActionTimeOrchestratorStatus;

    checks:
      RolePhaseActionTimeOrchestratorCheck[];

    authorizationResult:
      RolePhaseActionTimeOrchestratorResult[
        'authorizationResult'
      ];

    transportResult:
      SingleUseRolePhaseTransportResult |
      null;

    pre1CapturedAt:
      string |
      null;

    pre2CapturedAt:
      string |
      null;

    postSnapshotCapturedAt:
      string |
      null;

    transport:
      RolePhaseActionTimeTransport;

    requiresManualInspection:
      boolean;

    failure:
      RolePhaseActionTimeOrchestratorFailure |
      null;
  },
): RolePhaseActionTimeOrchestratorResult {
  return {
    schemaVersion: 1,

    status:
      options.status,

    checks:
      options.checks,

    authorizationResult:
      options.authorizationResult,

    transportResult:
      options.transportResult,

    pre1CapturedAt:
      options.pre1CapturedAt,

    pre2CapturedAt:
      options.pre2CapturedAt,

    postSnapshotCapturedAt:
      options.postSnapshotCapturedAt,

    transportAttempts:
      options.transport
        .getAttempts(),

    mutationCalls:
      options.transport
        .getMutationCalls(),

    requiresManualInspection:
      options
        .requiresManualInspection,

    failure:
      options.failure,

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  };
}

export async function runRolePhaseActionTimeOrchestrator(
  options: {
    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;

    snapshotProvider:
      RolePhaseActionTimeSnapshotProvider;

    humanAuthorizer:
      RolePhaseActionTimeHumanAuthorizer;

    transport:
      RolePhaseActionTimeTransport;

    now?:
      () => Date;
  },
): Promise<
  RolePhaseActionTimeOrchestratorResult
> {
  const checks:
    RolePhaseActionTimeOrchestratorCheck[] =
    [];

  const initialRequest =
    structuredClone(
      options.request,
    );

  const initialRequestJson =
    exactJson(
      initialRequest,
    );

  const initialPlanFingerprint =
    options.plan
      .planFingerprint;

  /*
   * ======================================================
   * 0. TRANSPORT DEBE ESTAR VIRGEN
   * ======================================================
   */
  const transportInitiallyPristine =
    !options.transport
      .isConsumed() &&
    options.transport
      .getAttempts() ===
        0 &&
    options.transport
      .getMutationCalls() ===
        0;

  addCheck(
    checks,
    'transport_pristine_before_authorization',
    transportInitiallyPristine,
    'Transporte virgen antes de PRE1.',
    'El transporte ya fue usado antes de la autorización.',
  );

  if (
    !transportInitiallyPristine
  ) {
    return result({
      status:
        'blocked_before_transport',

      checks,

      authorizationResult:
        null,

      transportResult:
        null,

      pre1CapturedAt:
        null,

      pre2CapturedAt:
        null,

      postSnapshotCapturedAt:
        null,

      transport:
        options.transport,

      requiresManualInspection:
        false,

      failure: {
        stage:
          'transport_precondition',

        message:
          'El transporte no estaba virgen antes de iniciar action-time.',
      },
    });
  }

  /*
   * ======================================================
   * 1. PRE1 → HUMAN AUTH → PRE2
   * ======================================================
   */
  const recordingProvider =
    new RecordingSnapshotProvider(
      options.snapshotProvider,
    );

  const authorizationResult =
    await runRolePhaseActionTimeAuthorization({
      plan:
        options.plan,

      request:
        options.request,

      snapshotProvider:
        recordingProvider,

      humanAuthorizer:
        options.humanAuthorizer,

      ...(options.now
        ? {
            now:
              options.now,
          }
        : {}),
    });

  const authorizationReady =
    authorizationResult.status ===
      'authorized_local' &&
    authorizationResult.authorized &&
    authorizationResult.authorization !==
      null &&
    authorizationResult.executionAllowed ===
      false &&
    authorizationResult.realTransportAllowed ===
      false;

  addCheck(
    checks,
    'action_time_authorization',
    authorizationReady,
    'Action-time PRE1/AUTH/PRE2 autorizado localmente.',
    'Action-time bloqueó antes del transporte.',
  );

  if (
    !authorizationReady ||
    !authorizationResult
      .authorization
  ) {
    return result({
      status:
        'blocked_before_transport',

      checks,

      authorizationResult,

      transportResult:
        null,

      pre1CapturedAt:
        authorizationResult
          .pre1CapturedAt,

      pre2CapturedAt:
        authorizationResult
          .pre2CapturedAt,

      postSnapshotCapturedAt:
        null,

      transport:
        options.transport,

      requiresManualInspection:
        false,

      failure: {
        stage:
          'authorization',

        message:
          'La autorización action-time no llegó a authorized_local.',
      },
    });
  }

  /*
   * La ruta válida del contrato de autorización
   * debe haber capturado exactamente PRE1 y PRE2.
   */
  const exactlyTwoAuthorizationSnapshots =
    recordingProvider
      .snapshots
      .length ===
        2;

  addCheck(
    checks,
    'authorization_snapshot_count',
    exactlyTwoAuthorizationSnapshots,
    'Autorización produjo exactamente PRE1 y PRE2.',
    'La autorización no produjo exactamente dos snapshots.',
  );

  const pre1 =
    recordingProvider
      .snapshots[0];

  const pre2 =
    recordingProvider
      .snapshots[1];

  if (
    !exactlyTwoAuthorizationSnapshots ||
    !pre1 ||
    !pre2
  ) {
    return result({
      status:
        'blocked_before_transport',

      checks,

      authorizationResult,

      transportResult:
        null,

      pre1CapturedAt:
        authorizationResult
          .pre1CapturedAt,

      pre2CapturedAt:
        authorizationResult
          .pre2CapturedAt,

      postSnapshotCapturedAt:
        null,

      transport:
        options.transport,

      requiresManualInspection:
        false,

      failure: {
        stage:
          'authorization_binding',

        message:
          'No fue posible recuperar exactamente PRE1 y PRE2.',
      },
    });
  }

  /*
   * ======================================================
   * 2. BINDING EXACTO
   * ======================================================
   *
   * authorized_local NO es un permiso genérico.
   *
   * Debe corresponder al request y plan exactos
   * observados al entrar al orquestador.
   */
  const authorizedRequestExact =
    exactJson(
      authorizationResult
        .request,
    ) ===
      initialRequestJson &&
    exactJson(
      options.request,
    ) ===
      initialRequestJson &&
    authorizationResult
      .request
      .requestFingerprint ===
      initialRequest
        .requestFingerprint &&
    authorizationResult
      .request
      .operationId ===
      initialRequest
        .operationId &&
    authorizationResult
      .request
      .blueprintId ===
      initialRequest
        .blueprintId &&
    authorizationResult
      .request
      .guildId ===
      initialRequest
        .guildId;

  addCheck(
    checks,
    'authorized_request_exact',
    authorizedRequestExact,
    'Request autorizado coincide exactamente con el request inicial.',
    'Request autorizado no coincide exactamente con el request inicial.',
  );

  const authorizationBindingExact =
    authorizationResult
      .authorization
      .guildId ===
        initialRequest.guildId &&
    authorizationResult
      .authorization
      .operationId ===
        initialRequest.operationId &&
    authorizationResult
      .authorization
      .blueprintId ===
        initialRequest.blueprintId &&
    authorizationResult
      .authorization
      .requestFingerprint ===
        initialRequest
          .requestFingerprint &&
    authorizationResult
      .authorization
      .rolePhasePlanFingerprint ===
        initialPlanFingerprint &&
    options.plan
      .planFingerprint ===
        initialPlanFingerprint;

  addCheck(
    checks,
    'authorization_binding_exact',
    authorizationBindingExact,
    'Artifact action-time está ligado al request y plan exactos.',
    'Artifact action-time no coincide con request/plan inicial.',
  );

  /*
   * Una instancia pudo ser consumida externamente
   * mientras la persona confirmaba.
   *
   * Volvemos a exigir pristine inmediatamente
   * antes de execute().
   */
  const transportStillPristine =
    !options.transport
      .isConsumed() &&
    options.transport
      .getAttempts() ===
        0 &&
    options.transport
      .getMutationCalls() ===
        0;

  addCheck(
    checks,
    'transport_pristine_after_authorization',
    transportStillPristine,
    'Transporte continúa virgen después de PRE2.',
    'El transporte cambió durante la autorización humana.',
  );

  if (
    !authorizedRequestExact ||
    !authorizationBindingExact ||
    !transportStillPristine
  ) {
    return result({
      status:
        'blocked_before_transport',

      checks,

      authorizationResult,

      transportResult:
        null,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        pre2.capturedAt,

      postSnapshotCapturedAt:
        null,

      transport:
        options.transport,

      requiresManualInspection:
        false,

      failure: {
        stage:
          'authorization_binding',

        message:
          'Falló el binding exacto inmediatamente antes del transporte.',
      },
    });
  }

  /*
   * ======================================================
   * 3. ÚNICA LLAMADA AL TRANSPORTE
   * ======================================================
   */
  let transportResult:
    SingleUseRolePhaseTransportResult;

  try {
    transportResult =
      await options.transport
        .execute(
          structuredClone(
            authorizationResult
              .request,
          ),
        );
  } catch (
    error
  ) {
    const mutationCalls =
      options.transport
        .getMutationCalls();

    addCheck(
      checks,
      'transport_execution',
      false,
      '',
      `Transporte Role Phase falló: ${errorMessage(error)}`,
    );

    /*
     * Una vez que mutationCalls > 0,
     * el resultado remoto es potencialmente ambiguo.
     *
     * Se permite solo reinspección diagnóstica.
     * Nunca retry.
     * Nunca rollback.
     */
    let diagnosticPost:
      DiscordGuildSnapshot |
      null =
      null;

    if (
      mutationCalls >
        0
    ) {
      try {
        diagnosticPost =
          await recordingProvider
            .capture();

        addCheck(
          checks,
          'ambiguous_failure_reinspection',
          true,
          `Snapshot diagnóstico POST capturado: ${diagnosticPost.capturedAt}.`,
          '',
        );
      } catch (
        inspectionError
      ) {
        addCheck(
          checks,
          'ambiguous_failure_reinspection',
          false,
          '',
          `Falló también la reinspección diagnóstica: ${errorMessage(inspectionError)}`,
        );
      }
    }

    return result({
      status:
        'transport_failed',

      checks,

      authorizationResult,

      transportResult:
        null,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        pre2.capturedAt,

      postSnapshotCapturedAt:
        diagnosticPost
          ?.capturedAt ??
        null,

      transport:
        options.transport,

      requiresManualInspection:
        mutationCalls >
          0,

      failure: {
        stage:
          'transport',

        message:
          errorMessage(
            error,
          ),
      },
    });
  }

  addCheck(
    checks,
    'transport_execution',
    true,
    `Transporte completó una operación local: ${transportResult.actualId}.`,
    '',
  );

  /*
   * ======================================================
   * 4. POST OBLIGATORIO
   * ======================================================
   */
  let post:
    DiscordGuildSnapshot;

  try {
    post =
      await recordingProvider
        .capture();
  } catch (
    error
  ) {
    addCheck(
      checks,
      'post_snapshot_capture',
      false,
      '',
      `El transporte respondió, pero POST falló: ${errorMessage(error)}`,
    );

    return result({
      status:
        'postcondition_failed',

      checks,

      authorizationResult,

      transportResult,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        pre2.capturedAt,

      postSnapshotCapturedAt:
        null,

      transport:
        options.transport,

      requiresManualInspection:
        true,

      failure: {
        stage:
          'post_inspection',

        message:
          errorMessage(
            error,
          ),
      },
    });
  }

  addCheck(
    checks,
    'post_snapshot_capture',
    true,
    `Snapshot POST capturado: ${post.capturedAt}.`,
    '',
  );

  /*
   * ======================================================
   * 5. POSTCONDITIONS
   * ======================================================
   */
  const sameGuild =
    pre2.guild.id ===
      initialRequest.guildId &&
    post.guild.id ===
      initialRequest.guildId &&
    transportResult.guildId ===
      initialRequest.guildId;

  addCheck(
    checks,
    'post_guild_identity',
    sameGuild,
    'PRE2, POST, request y transporte pertenecen al mismo Guild.',
    'La identidad Guild no coincide en POST.',
  );

  const pre2Ms =
    validDate(
      pre2.capturedAt,
    );

  const postMs =
    validDate(
      post.capturedAt,
    );

  const temporalOrder =
    pre2Ms !==
      null &&
    postMs !==
      null &&
    postMs >=
      pre2Ms;

  addCheck(
    checks,
    'post_snapshot_temporal_order',
    temporalOrder,
    'POST no es anterior a PRE2.',
    'POST es temporalmente anterior a PRE2.',
  );

  const preRoleMap =
    new Map(
      pre2.roles.map(
        role => [
          role.id,
          role,
        ] as const,
      ),
    );

  const postRoleMap =
    new Map(
      post.roles.map(
        role => [
          role.id,
          role,
        ] as const,
      ),
    );

  const addedRoleIds =
    post.roles
      .filter(
        role =>
          !preRoleMap.has(
            role.id,
          ),
      )
      .map(
        role =>
          role.id,
      )
      .sort();

  const removedRoleIds =
    pre2.roles
      .filter(
        role =>
          !postRoleMap.has(
            role.id,
          ),
      )
      .map(
        role =>
          role.id,
      )
      .sort();

  const expectedSingleAddition =
    addedRoleIds.length ===
      1 &&
    addedRoleIds[0] ===
      transportResult.actualId;

  addCheck(
    checks,
    'post_expected_role_addition',
    expectedSingleAddition,
    `La única adición de rol es ${transportResult.actualId}.`,
    `Adiciones inesperadas: ${addedRoleIds.join(', ') || '(ninguna)'}.`,
  );

  addCheck(
    checks,
    'post_no_role_removals',
    removedRoleIds.length ===
      0,
    'No desapareció ningún rol preexistente.',
    `Roles eliminados inesperadamente: ${removedRoleIds.join(', ') || '(ninguno)'}.`,
  );

  const preExistingRoles =
    pre2.roles.filter(
      role =>
        postRoleMap.has(
          role.id,
        ),
    );

  const postExistingRoles =
    post.roles.filter(
      role =>
        preRoleMap.has(
          role.id,
        ),
    );

  const existingRolesUnchanged =
    canonicalExistingRoles(
      preExistingRoles,
    ) ===
    canonicalExistingRoles(
      postExistingRoles,
    );

  addCheck(
    checks,
    'post_existing_roles_unchanged',
    existingRolesUnchanged,
    'Roles preexistentes no cambiaron fuera de position.',
    'Uno o más roles preexistentes cambiaron.',
  );

  const channelsUnchanged =
    canonicalChannels(
      pre2.channels,
    ) ===
    canonicalChannels(
      post.channels,
    );

  addCheck(
    checks,
    'post_channels_unchanged',
    channelsUnchanged,
    'Canales y categorías permanecen idénticos.',
    'Se detectaron cambios en canales o categorías.',
  );

  const createdRole =
    postRoleMap.get(
      transportResult.actualId,
    );

  const createdRoleExact =
    createdRole !==
      undefined &&
    createdRole.name ===
      initialRequest
        .payload
        .name &&
    createdRole.managed ===
      false &&
    createdRole.hoist ===
      initialRequest
        .payload
        .hoist &&
    createdRole.mentionable ===
      initialRequest
        .payload
        .mentionable &&
    createdRole.permissions
      .length ===
        0;

  addCheck(
    checks,
    'post_target_role_exact',
    createdRoleExact,
    'Rol creado cumple exactamente el payload Role Phase.',
    'Rol creado no cumple las postcondiciones Role Phase.',
  );

  const sameNameRoles =
    post.roles.filter(
      role =>
        role.name ===
          initialRequest
            .payload
            .name,
    );

  const targetUnique =
    sameNameRoles.length ===
      1 &&
    sameNameRoles[0]
      ?.id ===
      transportResult.actualId;

  addCheck(
    checks,
    'post_target_unique',
    targetUnique,
    'Target existe exactamente una vez.',
    `Se encontraron ${sameNameRoles.length} roles con el nombre target.`,
  );

  const transportBindingExact =
    transportResult.operationId ===
      initialRequest.operationId &&
    transportResult.blueprintId ===
      initialRequest.blueprintId &&
    transportResult.guildId ===
      initialRequest.guildId &&
    transportResult.requestFingerprint ===
      initialRequest
        .requestFingerprint &&
    transportResult.rolePhasePlanFingerprint ===
      initialPlanFingerprint &&
    exactJson(
      transportResult.payload,
    ) ===
      exactJson(
        initialRequest.payload,
      ) &&
    transportResult.attempts ===
      1 &&
    transportResult.mutationCalls ===
      1 &&
    transportResult.executionAllowed ===
      false;

  addCheck(
    checks,
    'transport_request_binding',
    transportBindingExact,
    'Resultado del transporte está ligado al request exacto.',
    'Resultado del transporte no coincide con el request exacto.',
  );

  const transportObservationExact =
    transportResult.observed.id ===
      transportResult.actualId &&
    transportResult.observed.guildId ===
      initialRequest.guildId &&
    transportResult.observed.name ===
      initialRequest
        .payload
        .name &&
    transportResult.observed.managed ===
      false &&
    transportResult.observed.hoist ===
      initialRequest
        .payload
        .hoist &&
    transportResult.observed.mentionable ===
      initialRequest
        .payload
        .mentionable &&
    transportResult.observed.permissions ===
      '0';

  addCheck(
    checks,
    'transport_observation_alignment',
    transportObservationExact,
    'Observación inmediata del transporte coincide con POST esperado.',
    'Observación del transporte no coincide con el payload exacto.',
  );

  const postconditionsPass =
    sameGuild &&
    temporalOrder &&
    expectedSingleAddition &&
    removedRoleIds.length ===
      0 &&
    existingRolesUnchanged &&
    channelsUnchanged &&
    createdRoleExact &&
    targetUnique &&
    transportBindingExact &&
    transportObservationExact;

  if (
    !postconditionsPass
  ) {
    return result({
      status:
        'postcondition_failed',

      checks,

      authorizationResult,

      transportResult,

      pre1CapturedAt:
        pre1.capturedAt,

      pre2CapturedAt:
        pre2.capturedAt,

      postSnapshotCapturedAt:
        post.capturedAt,

      transport:
        options.transport,

      requiresManualInspection:
        true,

      failure: {
        stage:
          'postcondition',

        message:
          'Una o más postcondiciones Role Phase fallaron.',
      },
    });
  }

  /*
   * completed_local significa únicamente:
   *
   * - la cadena local/fake terminó;
   * - POST fue exacto.
   *
   * NO significa autorización de ejecución real.
   */
  return result({
    status:
      'completed_local',

    checks,

    authorizationResult,

    transportResult,

    pre1CapturedAt:
      pre1.capturedAt,

    pre2CapturedAt:
      pre2.capturedAt,

    postSnapshotCapturedAt:
      post.capturedAt,

    transport:
      options.transport,

    requiresManualInspection:
      false,

    failure:
      null,
  });
}
