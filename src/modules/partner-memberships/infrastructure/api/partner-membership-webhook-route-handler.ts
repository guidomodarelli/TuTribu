/** HTTP adapter of `POST /api/webhooks/memberships`: verifies, validates and hands the notice to its use case. @module partner-membership-webhook-route-handler */
import "server-only";
import { HTTP_STATUS } from "@/src/constants/http-status";
import { createOwnJsonRouteBoundary } from "@/src/modules/shared/infrastructure/http/own-json-route-boundary";
import {
  PARTNER_WEBHOOK_HEADER,
  PARTNER_WEBHOOK_MAX_BODY_BYTES,
} from "@/src/modules/partner-memberships/constants/partner-memberships";
import type { processPartnerMembershipEvent } from "@/src/modules/partner-memberships/application/use-cases/manage-partner-memberships-use-cases";
import type { PartnerWebhookSecrets } from "@/src/modules/partner-memberships/infrastructure/config/partner-webhook-secrets";
import { verifyPartnerWebhookSignature } from "@/src/modules/partner-memberships/infrastructure/webhooks/partner-webhook-signature";
import {
  partnerMembershipWebhookBodySchema,
  partnerMembershipWebhookErrorSchema,
  partnerMembershipWebhookSuccessSchema,
  partnerSlugSchema,
  partnerWebhookIdSchema,
} from "./partner-membership-webhook-schemas";

/** Closed failures; copy is for the partner's developers, so it names the fix without internals. */
const PARTNER_WEBHOOK_FAILURES = {
  invalid_input: { status: HTTP_STATUS.badRequest, message: "El cuerpo del webhook no cumple el contrato." },
  body_too_large: { status: HTTP_STATUS.contentTooLarge, message: "El cuerpo del webhook es demasiado grande." },
  unauthorized: { status: HTTP_STATUS.unauthorized, message: "La firma del webhook no es válida o venció." },
  unknown_partner: { status: HTTP_STATUS.forbidden, message: "El partner no está habilitado." },
  unavailable: { status: HTTP_STATUS.serviceUnavailable, message: "No pudimos procesar el webhook. Reintentá más tarde." },
} as const;
const PARTNER_WEBHOOK_OPERATION = { feature: "partner-memberships", operation: "receive-partner-membership-webhook" } as const;

type PartnerWebhookFailure = { code: keyof typeof PARTNER_WEBHOOK_FAILURES; cause?: unknown };

/** Collaborators of the adapter; secrets and clock are injected so tests use real values. */
export type PartnerMembershipWebhookDependencies = {
  readSecrets: () => PartnerWebhookSecrets;
  now: () => Date;
  createModules: (input: { requestId: string }) => Promise<{
    partnerMemberships: { useCases: { processPartnerMembershipEvent: ReturnType<typeof processPartnerMembershipEvent> } };
  }>;
};

/**
 * Creates the webhook handler. The signature is checked over the raw body before parsing it; only then the
 * JSON is validated and applied. Duplicates answer 200 so the partner stops retrying.
 * @param dependencies - Secrets reader, clock and composition root.
 * @returns Route handler.
 */
export function createPartnerMembershipWebhookRouteHandler(dependencies: PartnerMembershipWebhookDependencies) {
  return async (request: Request): Promise<Response> => {
    const boundary = createOwnJsonRouteBoundary<PartnerWebhookFailure, { code: string; message: string; requestId: string }>({
      request, ...PARTNER_WEBHOOK_OPERATION, errorSchema: partnerMembershipWebhookErrorSchema,
      projectFailure: (failure, requestId) => ({
        status: PARTNER_WEBHOOK_FAILURES[failure.code].status,
        body: { code: failure.code, message: PARTNER_WEBHOOK_FAILURES[failure.code].message, requestId },
      }),
      invalidInput: () => ({ code: "invalid_input" as const }),
      unusableContract: () => ({ code: "unavailable" as const }),
      unexpectedFailure: (cause) => ({ code: "unavailable" as const, cause }),
    });
    try {
      const body = await request.text();
      if (Buffer.byteLength(body) > PARTNER_WEBHOOK_MAX_BODY_BYTES) return boundary.failure({ code: "body_too_large" });

      const partnerSlug = partnerSlugSchema.safeParse(request.headers.get(PARTNER_WEBHOOK_HEADER.partner) ?? "");
      const webhookId = partnerWebhookIdSchema.safeParse(request.headers.get(PARTNER_WEBHOOK_HEADER.id) ?? "");
      const secrets = partnerSlug.success ? dependencies.readSecrets().get(partnerSlug.data) : undefined;
      if (!partnerSlug.success || !webhookId.success || !secrets) return boundary.failure({ code: "unauthorized" });

      const verification = verifyPartnerWebhookSignature({
        body, webhookId: webhookId.data, secrets, now: dependencies.now(),
        timestamp: request.headers.get(PARTNER_WEBHOOK_HEADER.timestamp) ?? "",
        signatureHeader: request.headers.get(PARTNER_WEBHOOK_HEADER.signature) ?? "",
      });
      if (verification !== "valid") return boundary.failure({ code: "unauthorized" });

      let json: unknown;
      try { json = JSON.parse(body); } catch { return boundary.failure({ code: "invalid_input" }); }
      const payload = partnerMembershipWebhookBodySchema.safeParse(json);
      if (!payload.success) return boundary.failure({ code: "invalid_input" });

      const modules = await dependencies.createModules({ requestId: boundary.requestContext.requestId });
      const result = await modules.partnerMemberships.useCases.processPartnerMembershipEvent({
        partnerSlug: partnerSlug.data,
        webhookId: webhookId.data,
        type: payload.data.type,
        occurredAt: new Date(payload.data.occurred_at),
        accessUntil: payload.data.membership?.access_until ? new Date(payload.data.membership.access_until) : null,
        externalId: payload.data.user.external_id,
        email: payload.data.user.email,
      });
      if (result.status === "unknown_partner") return boundary.failure({ code: "unknown_partner" });
      return boundary.success(partnerMembershipWebhookSuccessSchema, {
        received: true,
        duplicate: result.status === "duplicate",
        outcome: result.status === "recorded" ? result.outcome : null,
      });
    } catch (error) {
      return boundary.unexpected(error);
    }
  };
}
