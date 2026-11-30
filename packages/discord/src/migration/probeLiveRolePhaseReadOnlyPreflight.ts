import {
  mkdir,
  readFile,
  writeFile,
} from 'node:fs/promises';

import path from 'node:path';

import {
  Client,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
} from 'discord.js';

import {
  inspectGuild,
} from '../inspector/inspectGuild.js';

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
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import {
  createRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

const token =
  process.env.DISCORD_TOKEN
    ?.trim();

const configuredGuildId =
  process.env.DISCORD_GUILD_ID
    ?.trim();

if (
  !token
) {
  throw new Error(
    'Falta DISCORD_TOKEN.',
  );
}

if (
  !configuredGuildId
) {
  throw new Error(
    'Falta DISCORD_GUILD_ID.',
  );
}

const operationArgument =
  process.argv
    .slice(
      2,
    )
    .find(
      value =>
        value.startsWith(
          '--operation=',
        ),
    );

const operationId =
  operationArgument
    ?.slice(
      '--operation='.length,
    )
    .trim();

if (
  !operationId
) {
  throw new Error(
    [
      'Falta --operation=<operationId>.',
      'El probe jamás selecciona automáticamente una operación.',
    ].join(
      ' ',
    ),
  );
}

const projectRoot =
  path.resolve(
    process.cwd(),
    '../..',
  );

const sessionPath =
  path.join(
    projectRoot,
    '.data',
    'execution-sessions',
    'latest.json',
  );

const authorizedSnapshotPath =
  path.join(
    projectRoot,
    '.data',
    'discord-snapshots',
    'latest.json',
  );

const planPath =
  path.join(
    projectRoot,
    '.data',
    'role-phase-plan',
    'latest.json',
  );

const outputDirectory =
  path.join(
    projectRoot,
    '.data',
    'role-phase-readonly-live',
  );

async function readJson<T>(
  filePath:
    string,
): Promise<T> {
  return JSON.parse(
    await readFile(
      filePath,
      'utf8',
    ),
  ) as T;
}

const session =
  await readJson<
    RolePhaseExecutionSessionView
  >(
    sessionPath,
  );

const authorizedSnapshot =
  await readJson<
    DiscordGuildSnapshot
  >(
    authorizedSnapshotPath,
  );

const plan =
  await readJson<
    RolePhasePlan
  >(
    planPath,
  );

const requestCreatedAt =
  new Date();

const request =
  createRolePhaseRealTransportRequest(
    plan,
    operationId,
    requestCreatedAt,
  );

/*
 * ========================================================
 * LOCAL FAIL-CLOSED BINDINGS — ANTES DE NETWORK
 * ========================================================
 */
if (
  request.guildId !==
    configuredGuildId
) {
  throw new Error(
    [
      'DISCORD_GUILD_ID no coincide con el request.',
      `Config=${configuredGuildId}.`,
      `Request=${request.guildId}.`,
    ].join(
      ' ',
    ),
  );
}

if (
  authorizedSnapshot.guild.id !==
    request.guildId
) {
  throw new Error(
    'Snapshot autorizado pertenece a otro Guild.',
  );
}

if (
  authorizedSnapshot.capturedAt !==
    session.source
      .snapshotCapturedAt
) {
  throw new Error(
    [
      'latest.json no es el snapshot ligado a la Session.',
      `Snapshot=${authorizedSnapshot.capturedAt}.`,
      `Session=${session.source.snapshotCapturedAt}.`,
    ].join(
      ' ',
    ),
  );
}

/*
 * ========================================================
 * LIVE READ-ONLY CONNECTION
 * ========================================================
 */
const client =
  new Client({
    intents: [
      GatewayIntentBits.Guilds,
    ],
  });

async function waitForReady():
  Promise<void> {
  if (
    client.isReady()
  ) {
    return;
  }

  await new Promise<void>(
    (
      resolve,
      reject,
    ) => {
      const timeout =
        setTimeout(
          () => {
            cleanup();

            reject(
              new Error(
                'Discord no emitió ClientReady en 20 segundos.',
              ),
            );
          },
          20_000,
        );

      const ready =
        (): void => {
          cleanup();
          resolve();
        };

      const error =
        (
          value:
            Error,
        ): void => {
          cleanup();
          reject(
            value,
          );
        };

      const cleanup =
        (): void => {
          clearTimeout(
            timeout,
          );

          client.off(
            Events.ClientReady,
            ready,
          );

          client.off(
            Events.Error,
            error,
          );
        };

      client.once(
        Events.ClientReady,
        ready,
      );

      client.once(
        Events.Error,
        error,
      );
    },
  );
}

try {
  console.log('');
  console.log(
    'Role Phase Live Read-Only Preflight v1',
  );
  console.log('');

  console.log(
    `Operation: ${request.operationId}`,
  );

  console.log(
    `Target:    ${request.payload.name}`,
  );

  console.log(
    `Guild:     ${request.guildId}`,
  );

  console.log(
    `Baseline:  ${session.source.snapshotCapturedAt}`,
  );

  console.log('');
  console.log(
    'Conectando Discord en modo read-only...',
  );

  await client.login(
    token,
  );

  await waitForReady();

  const guild =
    await client.guilds.fetch(
      configuredGuildId,
    );

  /*
   * Fetch remoto explícito de las colecciones que importan
   * al Role Phase preflight.
   */
  await guild.roles.fetch();

  const botMember =
    await guild.members.fetchMe();

  const administrator =
    botMember.permissions.has(
      PermissionFlagsBits
        .Administrator,
      false,
    );

  const manageRoles =
    botMember.permissions.has(
      PermissionFlagsBits
        .ManageRoles,
      false,
    );

  const liveSnapshot =
    await inspectGuild(
      guild,
    );

  const now =
    new Date();

  const result =
    evaluateRolePhaseLiveReadOnlyPreflight({
      session,

      plan,

      request,

      authorizedSnapshot,

      liveSnapshot,

      bot: {
        id:
          botMember.id,

        highestRoleId:
          botMember.roles
            .highest.id,

        highestRoleName:
          botMember.roles
            .highest.name,

        highestRolePosition:
          botMember.roles
            .highest.position,

        administrator,

        manageRoles,
      },

      now,
    });

  const report = {
    ...result,

    connectionAttempted:
      true,

    connected:
      true,

    connectedUserId:
      client.user
        ?.id ??
      null,

    connectedGuild: {
      id:
        guild.id,

      name:
        guild.name,
    },

    /*
     * Estas fronteras son literales e inmutables.
     */
    discordMutationCalls:
      0,

    realRunAttemptClaimConsumed:
      false,

    executionAllowed:
      false,

    realTransportAllowed:
      false,
  } as const;

  await mkdir(
    outputDirectory,
    {
      recursive:
        true,
    },
  );

  const outputPath =
    path.join(
      outputDirectory,
      'latest.json',
    );

  await writeFile(
    outputPath,
    JSON.stringify(
      report,
      null,
      2,
    ) + '\n',
    'utf8',
  );

  console.log('');
  console.log(
    '===== READ-ONLY RESULT =====',
  );

  console.log(
    `Estado: ${result.status}`,
  );

  console.log(
    `ManageRoles seguro: ${result.summary.manageRolesSafe ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Jerarquía creación segura: ${result.summary.hierarchySafe ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Target ausente: ${result.summary.targetAbsent ? 'SÍ' : 'NO'}`,
  );

  console.log(
    `Matches exactos target: ${result.target.exactMatchCount}`,
  );

  console.log(
    `Drift estructural: ${result.summary.noStructuralDrift ? 'NO' : 'SÍ/BLOQUEADO'}`,
  );

  console.log(
    `Checks PASS: ${result.summary.pass}`,
  );

  console.log(
    `Checks BLOCK: ${result.summary.block}`,
  );

  console.log('');

  for (
    const check of
    result.checks.filter(
      candidate =>
        candidate.status ===
        'block',
    )
  ) {
    console.log(
      `BLOCK ${check.id}: ${check.details}`,
    );
  }

  console.log('');
  console.log(
    `Reporte local: ${outputPath}`,
  );

  console.log('');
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
    'DISCORD MUTATION CALLS: 0',
  );

  console.log(
    'EXECUTION ALLOWED: NO',
  );

  console.log(
    'REAL TRANSPORT ALLOWED: NO',
  );
} finally {
  client.destroy();
}
