import {
  claimRolePhaseDurableRealRunAttempt,
} from './rolePhaseDurableRealRunAttemptClaim.js';

import type {
  RolePhaseDurableRealRunAttemptClaimResult,
} from './rolePhaseDurableRealRunAttemptClaimTypes.js';

import type {
  RolePhaseDurableSingleOperationClaim,
  RolePhaseExecutionSessionView,
} from './rolePhaseDurableSingleOperationAuthorizationTypes.js';

import type {
  RolePhaseLiveAuthorizationPackage,
} from './rolePhaseLiveAuthorizationPackageTypes.js';

import type {
  RolePhaseActionTimeTransport,
} from './rolePhaseActionTimeOrchestratorTypes.js';

import type {
  RolePhasePlan,
} from './rolePhasePlanTypes.js';

import {
  verifyRolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundary.js';

import type {
  RolePhaseRealTransportRequest,
} from './rolePhaseRealTransportBoundaryTypes.js';

import type {
  SingleUseRolePhaseTransportResult,
} from './rolePhaseSingleOperationTransportTypes.js';

export type RolePhasePostAuthorizationAttemptTransportErrorCode =
  | 'ROLE_PHASE_POST_AUTH_SINGLE_USE_CONSUMED'
  | 'ROLE_PHASE_POST_AUTH_REQUEST_MISMATCH'
  | 'ROLE_PHASE_POST_AUTH_REQUEST_REJECTED'
  | 'ROLE_PHASE_POST_AUTH_ATTEMPT_CLAIM_BLOCKED'
  | 'ROLE_PHASE_POST_AUTH_ATTEMPT_CLAIM_INVALID'
  | 'ROLE_PHASE_POST_AUTH_TRANSPORT_FACTORY_FAILED'
  | 'ROLE_PHASE_POST_AUTH_INNER_TRANSPORT_NOT_PRISTINE';

export class RolePhasePostAuthorizationAttemptTransportError
extends Error {
  readonly code:
    RolePhasePostAuthorizationAttemptTransportErrorCode;

  constructor(
    code:
      RolePhasePostAuthorizationAttemptTransportErrorCode,

    message:
      string,
  ) {
    super(
      message,
    );

    this.name =
      'RolePhasePostAuthorizationAttemptTransportError';

    this.code =
      code;
  }
}

type AttemptClaimer =
  typeof claimRolePhaseDurableRealRunAttempt;

type RequestVerifier =
  (
    plan:
      RolePhasePlan,

    request:
      RolePhaseRealTransportRequest,

    now:
      Date,
  ) => boolean;

export interface RolePhasePostAuthorizationAttemptTransportOptions {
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

  /*
   * Debe ser LAZY.
   *
   * Esta función NO se llama hasta que el
   * Real-Run Attempt Claim fue adquirido.
   */
  transportFactory:
    () => RolePhaseActionTimeTransport;

  now?:
    () => Date;

  /*
   * Overrides únicamente para tests locales.
   *
   * El futuro entrypoint productivo NO debe
   * establecer estos campos.
   */
  testing?:
    {
      attemptClaimer?:
        AttemptClaimer;

      requestVerifier?:
        RequestVerifier;
    };
}

function exactJson(
  value:
    unknown,
): string {
  return JSON.stringify(
    value,
  );
}

function defaultRequestVerifier(
  plan:
    RolePhasePlan,

  request:
    RolePhaseRealTransportRequest,

  now:
    Date,
): boolean {
  const verification =
    verifyRolePhaseRealTransportRequest(
      plan,
      request,
      now,
    );

  return (
    verification.status ===
      'valid' &&
    verification.summary
      .valid
  );
}

/*
 * Frontera POST-AUTHORIZATION para Role Phase.
 *
 * El Action-Time Orchestrator llama execute()
 * solamente después de:
 *
 *   PRE1
 *   → autorización humana
 *   → PRE2
 *   → binding exacto
 *
 * Este objeto permanece incapaz de construir
 * el transport concreto hasta adquirir primero
 * el Real-Run Attempt Claim irreversible.
 *
 * Orden obligatorio dentro de execute():
 *
 *   1. consumir esta instancia;
 *   2. comprobar request exacto;
 *   3. revalidar request;
 *   4. adquirir Attempt Claim;
 *   5. comprobar resultado del claim;
 *   6. construir transport concreto;
 *   7. comprobar transport virgen;
 *   8. delegar exactamente una vez.
 *
 * No retry.
 * No rollback.
 * No segundo execute().
 */
export class RolePhasePostAuthorizationAttemptTransport
implements RolePhaseActionTimeTransport {
  private consumed =
    false;

  private attempts =
    0;

  private innerTransport:
    RolePhaseActionTimeTransport |
    null =
    null;

  private transportConstructed =
    false;

  private attemptClaimResult:
    RolePhaseDurableRealRunAttemptClaimResult |
    null =
    null;

  private readonly session:
    RolePhaseExecutionSessionView;

  private readonly plan:
    RolePhasePlan;

  private readonly expectedRequest:
    RolePhaseRealTransportRequest;

  private readonly expectedRequestJson:
    string;

  private readonly authorizationClaim:
    RolePhaseDurableSingleOperationClaim;

  private readonly authorizationPackage:
    RolePhaseLiveAuthorizationPackage;

  constructor(
    private readonly options:
      RolePhasePostAuthorizationAttemptTransportOptions,
  ) {
    this.session =
      structuredClone(
        options.session,
      );

    this.plan =
      structuredClone(
        options.plan,
      );

    this.expectedRequest =
      structuredClone(
        options.request,
      );

    this.expectedRequestJson =
      exactJson(
        this.expectedRequest,
      );

    this.authorizationClaim =
      structuredClone(
        options.authorizationClaim,
      );

    this.authorizationPackage =
      structuredClone(
        options.authorizationPackage,
      );
  }

  async execute(
    request:
      RolePhaseRealTransportRequest,
  ): Promise<
    SingleUseRolePhaseTransportResult
  > {
    this.attempts +=
      1;

    if (
      this.consumed
    ) {
      throw new RolePhasePostAuthorizationAttemptTransportError(
        'ROLE_PHASE_POST_AUTH_SINGLE_USE_CONSUMED',
        [
          'La frontera post-authorization ya fue consumida.',
          'Retry prohibido.',
        ].join(
          ' ',
        ),
      );
    }

    /*
     * Single-use desde el PRIMER execute(),
     * incluso si todavía no existe mutation call.
     */
    this.consumed =
      true;

    /*
     * El orchestrator ya comprobó binding exacto,
     * pero esta frontera vuelve a sellarlo antes
     * del claim irreversible.
     */
    if (
      exactJson(
        request,
      ) !==
        this.expectedRequestJson
    ) {
      throw new RolePhasePostAuthorizationAttemptTransportError(
        'ROLE_PHASE_POST_AUTH_REQUEST_MISMATCH',
        [
          'El request recibido después de PRE2 no coincide',
          'exactamente con el request ligado a esta frontera.',
          'No se adquirió Attempt Claim.',
        ].join(
          ' ',
        ),
      );
    }

    const now =
      this.options.now
        ? this.options.now()
        : new Date();

    const requestVerifier =
      this.options.testing
        ?.requestVerifier ??
      defaultRequestVerifier;

    if (
      !requestVerifier(
        this.plan,
        request,
        now,
      )
    ) {
      throw new RolePhasePostAuthorizationAttemptTransportError(
        'ROLE_PHASE_POST_AUTH_REQUEST_REJECTED',
        [
          'El request dejó de ser válido inmediatamente',
          'antes del Attempt Claim.',
          'No se construyó transport concreto.',
        ].join(
          ' ',
        ),
      );
    }

    const attemptClaimer =
      this.options.testing
        ?.attemptClaimer ??
      claimRolePhaseDurableRealRunAttempt;

    /*
     * Frontera irreversible.
     *
     * claimRolePhaseDurableRealRunAttempt vuelve a
     * validar Session, freshness, Durable Claim,
     * Authorization Package y request antes de wx.
     */
    const claimResult =
      await attemptClaimer({
        attemptsDirectory:
          this.options
            .attemptsDirectory,

        session:
          structuredClone(
            this.session,
          ),

        plan:
          structuredClone(
            this.plan,
          ),

        request:
          structuredClone(
            request,
          ),

        authorizationClaim:
          structuredClone(
            this.authorizationClaim,
          ),

        authorizationPackage:
          structuredClone(
            this.authorizationPackage,
          ),

        now,
      });

    this.attemptClaimResult =
      claimResult;

    if (
      claimResult.status !==
        'claimed'
    ) {
      throw new RolePhasePostAuthorizationAttemptTransportError(
        'ROLE_PHASE_POST_AUTH_ATTEMPT_CLAIM_BLOCKED',
        [
          'Real-Run Attempt Claim bloqueado.',
          `Reason=${claimResult.blockReason ?? 'unknown'}.`,
          'No se construyó transport concreto.',
        ].join(
          ' ',
        ),
      );
    }

    const claimShapeValid =
      claimResult.claim !==
        null &&
      claimResult.claimAcquiredThisRun ===
        true &&
      claimResult.sessionOpportunityConsumed ===
        true &&
      claimResult.transportCalls ===
        0 &&
      claimResult.mutationCalls ===
        0 &&
      claimResult.executionAllowed ===
        false &&
      claimResult.realTransportAllowed ===
        false;

    if (
      !claimShapeValid
    ) {
      /*
       * Si status=claimed pero el resultado es
       * inconsistente, tratamos la oportunidad como
       * consumida y paramos. Nunca se intenta arreglar
       * ni reclamar otra vez.
       */
      throw new RolePhasePostAuthorizationAttemptTransportError(
        'ROLE_PHASE_POST_AUTH_ATTEMPT_CLAIM_INVALID',
        [
          'Attempt Claim adquirido con resultado inconsistente.',
          'La Session debe considerarse consumida.',
          'Retry prohibido.',
        ].join(
          ' ',
        ),
      );
    }

    /*
     * IMPORTANTE:
     * la capacidad concreta se materializa SOLO
     * después del marker irreversible.
     */
    let transport:
      RolePhaseActionTimeTransport;

    try {
      transport =
        this.options
          .transportFactory();
    } catch (
      error
    ) {
      throw new RolePhasePostAuthorizationAttemptTransportError(
        'ROLE_PHASE_POST_AUTH_TRANSPORT_FACTORY_FAILED',
        [
          'Attempt Claim ya adquirido.',
          'Falló la construcción del transport concreto.',
          'La Session permanece consumida.',
          'Retry prohibido.',
          error instanceof Error
            ? `Error=${error.message}`
            : `Error=${String(error)}`,
        ].join(
          ' ',
        ),
      );
    }

    this.innerTransport =
      transport;

    this.transportConstructed =
      true;

    const pristine =
      !transport.isConsumed() &&
      transport.getAttempts() ===
        0 &&
      transport.getMutationCalls() ===
        0;

    if (
      !pristine
    ) {
      throw new RolePhasePostAuthorizationAttemptTransportError(
        'ROLE_PHASE_POST_AUTH_INNER_TRANSPORT_NOT_PRISTINE',
        [
          'Attempt Claim ya adquirido.',
          'El transport concreto no estaba virgen.',
          'La Session permanece consumida.',
          'Retry prohibido.',
        ].join(
          ' ',
        ),
      );
    }

    /*
     * Exactamente una delegación.
     *
     * Si falla después de mutationCalls > 0,
     * el orchestrator hará reinspección POST
     * diagnóstica y exigirá inspección manual.
     */
    return transport.execute(
      structuredClone(
        request,
      ),
    );
  }

  isConsumed():
    boolean {
    return this.consumed;
  }

  getAttempts():
    number {
    return this.attempts;
  }

  getMutationCalls():
    number {
    return this.innerTransport
      ?.getMutationCalls() ??
      0;
  }

  isAttemptClaimAcquired():
    boolean {
    return (
      this.attemptClaimResult
        ?.status ===
          'claimed' &&
      this.attemptClaimResult
        .claimAcquiredThisRun ===
          true
    );
  }

  isTransportConstructed():
    boolean {
    return this.transportConstructed;
  }

  getAttemptClaimResult():
    RolePhaseDurableRealRunAttemptClaimResult |
    null {
    return this.attemptClaimResult
      ? structuredClone(
          this.attemptClaimResult,
        )
      : null;
  }
}
