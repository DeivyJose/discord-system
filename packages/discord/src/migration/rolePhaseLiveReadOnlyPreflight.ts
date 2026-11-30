import type {
  DiscordGuildSnapshot,
} from '../inspector/types.js';

import {
  createLiveDriftBaseline,
  normalizeDiscordStructureSnapshot,
  verifyLiveDrift,
} from './liveDrift.js';

import {
  verifyRolePhaseDurableSingleOperationAuthorization,
} from './rolePhaseDurableSingleOperationAuthorization.js';

import type {
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import type {
  RolePhaseLiveReadOnlyBotObservation,
  RolePhaseLiveReadOnlyPreflightCheck,
  RolePhaseLiveReadOnlyPreflightResult,
} from './rolePhaseLiveReadOnlyPreflightTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

const LIVE_SNAPSHOT_MAX_AGE_MS =
  2 * 60 * 1000;

const CLOCK_SKEW_MS =
  5 * 1000;

function addCheck(
  checks:
    RolePhaseLiveReadOnlyPreflightCheck[],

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

function dateMs(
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

/*
 * Evaluador PURO de la evidencia obtenida por el probe live.
 *
 * No recibe Client.
 * No recibe Guild.
 * No recibe gateway.
 * No recibe transport.
 * No toca filesystem.
 * No consume claims.
 * No puede mutar Discord.
 */
export function evaluateRolePhaseLiveReadOnlyPreflight(
  options: {
    session:
      RolePhaseExecutionSessionView;

    plan:
      RolePhasePlan;

    request:
      RolePhaseRealTransportRequest;

    authorizedSnapshot:
      DiscordGuildSnapshot;

    liveSnapshot:
      DiscordGuildSnapshot;

    bot:
      RolePhaseLiveReadOnlyBotObservation;

    now?:
      Date;
  },
): RolePhaseLiveReadOnlyPreflightResult {
  const now =
    options.now ??
    new Date();

  const {
    session,
    plan,
    request,
    authorizedSnapshot,
    liveSnapshot,
    bot,
  } =
    options;

  const checks:
    RolePhaseLiveReadOnlyPreflightCheck[] =
    [];

  /*
   * ======================================================
   * 1. AUTORIZACIÓN ESTRUCTURAL LOCAL
   * ======================================================
   *
   * Esto NO consume el durable authorization claim.
   * Solo reutiliza la validación fail-closed ya existente.
   */
  const authorizationVerification =
    verifyRolePhaseDurableSingleOperationAuthorization({
      session,

      plan,

      request,

      now,
    });

  const authorizationValid =
    authorizationVerification.status ===
      'valid' &&
    authorizationVerification
      .summary
      .valid;

  addCheck(
    checks,
    'authorization_structure',
    authorizationValid,
    'Execution Session, Role Phase Plan y request siguen siendo válidos.',
    'La autorización estructural local ya no es válida.',
  );

  /*
   * ======================================================
   * 2. SNAPSHOT AUTORIZADO
   * ======================================================
   */
  const authorizedGuildValid =
    authorizedSnapshot.guild.id ===
      request.guildId;

  addCheck(
    checks,
    'authorized_snapshot_guild',
    authorizedGuildValid,
    'Snapshot autorizado pertenece al Guild exacto.',
    'Snapshot autorizado pertenece a otro Guild.',
  );

  const authorizedCapturedAtValid =
    authorizedSnapshot.capturedAt ===
      session.source
        .snapshotCapturedAt;

  addCheck(
    checks,
    'authorized_snapshot_binding',
    authorizedCapturedAtValid,
    'Snapshot autorizado coincide exactamente con la Session.',
    'El snapshot autorizado no coincide con snapshotCapturedAt de la Session.',
  );

  /*
   * ======================================================
   * 3. SNAPSHOT LIVE
   * ======================================================
   */
  const liveGuildValid =
    liveSnapshot.guild.id ===
      request.guildId;

  addCheck(
    checks,
    'live_guild_identity',
    liveGuildValid,
    'Inspección live pertenece al Guild exacto.',
    'La inspección live pertenece a otro Guild.',
  );

  const liveCapturedAtMs =
    dateMs(
      liveSnapshot.capturedAt,
    );

  const nowMs =
    now.getTime();

  const liveSnapshotFresh =
    liveCapturedAtMs !==
      null &&
    liveCapturedAtMs <=
      nowMs +
        CLOCK_SKEW_MS &&
    nowMs -
      liveCapturedAtMs <=
        LIVE_SNAPSHOT_MAX_AGE_MS;

  addCheck(
    checks,
    'live_snapshot_freshness',
    liveSnapshotFresh,
    'Snapshot live fue capturado en la ventana read-only permitida.',
    'Snapshot live no es suficientemente fresco.',
  );

  /*
   * ======================================================
   * 4. PERMISOS DEL BOT
   * ======================================================
   */
  const manageRolesSafe =
    bot.manageRoles &&
    !bot.administrator;

  addCheck(
    checks,
    'manage_roles_without_administrator',
    manageRolesSafe,
    'Compai posee ManageRoles explícito y no posee Administrator.',
    'Se requiere ManageRoles explícito y Administrator debe estar ausente.',
  );

  const highestRoleKnown =
    bot.highestRoleId
      .trim()
      .length >
      0 &&
    bot.highestRoleName
      .trim()
      .length >
      0 &&
    Number.isInteger(
      bot.highestRolePosition,
    ) &&
    bot.highestRolePosition >
      0;

  addCheck(
    checks,
    'bot_highest_role',
    highestRoleKnown,
    'Rol más alto de Compai fue observado y está por encima de @everyone.',
    'No se pudo establecer una jerarquía utilizable para Compai.',
  );

  /*
   * Para create_role no existe aún un rol target con el
   * cual comparar posiciones. La condición de jerarquía
   * segura para CREACIÓN queda limitada a:
   *
   * - ManageRoles explícito;
   * - Administrator ausente;
   * - rol superior del bot conocido y > @everyone.
   */
  const hierarchySafe =
    manageRolesSafe &&
    highestRoleKnown;

  addCheck(
    checks,
    'role_creation_hierarchy',
    hierarchySafe,
    'Jerarquía mínima para crear un nuevo rol es segura.',
    'La jerarquía mínima para creación de rol no es segura.',
  );

  /*
   * ======================================================
   * 5. TARGET EXACTO
   * ======================================================
   */
  const exactMatches =
    liveSnapshot.roles.filter(
      role =>
        role.name ===
          request.payload.name,
    );

  const target = {
    name:
      request.payload.name,

    exactMatchCount:
      exactMatches.length,

    exactMatchRoleIds:
      exactMatches.map(
        role =>
          role.id,
      ),

    absent:
      exactMatches.length ===
      0,

    duplicateDetected:
      exactMatches.length >
      1,
  };

  addCheck(
    checks,
    'target_absent',
    target.absent,
    `El rol target "${target.name}" no existe.`,
    `El rol target "${target.name}" ya existe.`,
  );

  addCheck(
    checks,
    'target_not_duplicated',
    !target.duplicateDetected,
    'No existen duplicados exactos del target.',
    `Existen ${target.exactMatchCount} roles con el nombre exacto del target.`,
  );

  /*
   * ======================================================
   * 6. LIVE DRIFT
   * ======================================================
   */
  let drift:
    RolePhaseLiveReadOnlyPreflightResult[
      'drift'
    ] =
    null;

  let noStructuralDrift =
    false;

  try {
    const context = {
      sessionId:
        session.sessionId,

      gateFingerprint:
        session.gateFingerprint,

      gateEnvelopeFingerprint:
        session
          .gateEnvelopeFingerprint,
    };

    const normalizedAuthorized =
      normalizeDiscordStructureSnapshot(
        authorizedSnapshot,
      );

    const normalizedLive =
      normalizeDiscordStructureSnapshot(
        liveSnapshot,
      );

    const baseline =
      createLiveDriftBaseline(
        normalizedAuthorized,
        context,
        new Date(
          session.source
            .snapshotCapturedAt,
        ),
      );

    drift =
      verifyLiveDrift(
        baseline,
        normalizedLive,
        context,
        now,
      );

    noStructuralDrift =
      drift.status ===
        'valid' &&
      drift.summary
        .valid &&
      !drift.summary
        .driftDetected;
  } catch {
    noStructuralDrift =
      false;
  }

  addCheck(
    checks,
    'structural_drift',
    noStructuralDrift,
    'No se detectó drift estructural.',
    'Se detectó drift estructural o no fue posible verificarlo.',
  );

  /*
   * ======================================================
   * FINAL
   * ======================================================
   */
  const pass =
    checks.filter(
      check =>
        check.status ===
        'pass',
    ).length;

  const block =
    checks.filter(
      check =>
        check.status ===
        'block',
    ).length;

  const valid =
    block ===
      0;

  return {
    schemaVersion:
      1,

    generatedAt:
      now.toISOString(),

    mode:
      'role_phase_live_read_only_preflight',

    status:
      valid
        ? 'ready_read_only'
        : 'blocked',

    guildId:
      request.guildId,

    operationId:
      request.operationId,

    blueprintId:
      request.blueprintId,

    requestFingerprint:
      request.requestFingerprint,

    rolePhasePlanFingerprint:
      plan.planFingerprint,

    authorizedSnapshotCapturedAt:
      session.source
        .snapshotCapturedAt,

    liveSnapshotCapturedAt:
      liveSnapshot.capturedAt ||
      null,

    authorizationVerification,

    drift,

    bot: {
      ...bot,
    },

    target,

    checks,

    summary: {
      pass,

      block,

      valid,

      noStructuralDrift,

      targetAbsent:
        target.absent,

      manageRolesSafe,

      hierarchySafe,
    },

    readOnly:
      true,

    realRunAttemptClaimConsumed:
      false,

    transportConstructed:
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
