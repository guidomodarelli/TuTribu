import { vi, describe, it, expect, beforeEach, afterEach, type Mock } from "vitest";
import {
  GET,
  POST,
} from "@/app/api/tribes/[slug]/invitations/route";
import {
  DELETE,
  PATCH,
} from "@/app/api/tribes/[slug]/invitations/[invitationId]/route";
import { createRequestModules } from "@/src/modules/setup";

const getAuthenticatedMember = vi.fn();
const listTribeInvitations = vi.fn();
const createTribeInvitation = vi.fn();
const revokeTribeInvitation = vi.fn();
const updateTribeInvitationReferralMetadata = vi.fn();

vi.mock("@/src/modules/setup", () => ({
  createRequestModules: vi.fn(),
}));

vi.mock(
  "@/src/modules/shared/infrastructure/observability/server-logger",
  () => ({
    createServerLogger: vi.fn(() => ({
      error: vi.fn(),
      info: vi.fn(),
    })),
  })
);

class MockJsonResponse {
  status: number;

  constructor(
    private readonly body: Record<string, unknown>,
    init?: ResponseInit
  ) {
    this.status = init?.status ?? 200;
  }

  static json(body: Record<string, unknown>, init?: ResponseInit) {
    return new MockJsonResponse(body, init);
  }

  async json() {
    return this.body;
  }
}

function buildRequest(body?: unknown): Request {
  return {
    headers: new Headers(),
    json: async () => body,
    method: "POST",
    url: "https://tutribu.example.com/api/tribes/matematica-pro/invitations",
  } as unknown as Request;
}

function buildMalformedJsonRequest(): Request {
  return {
    headers: new Headers(),
    json: async () => {
      throw new Error("Invalid JSON");
    },
    method: "PATCH",
    url: "https://tutribu.example.com/api/tribes/matematica-pro/invitations/invitation-1",
  } as unknown as Request;
}

const VALID_CREATE_BODY = {
  subscriptionAssociation: { type: "current" },
} as const;

function buildTribeContext() {
  return {
    params: Promise.resolve({
      slug: "matematica-pro",
    }),
  };
}

function buildInvitationContext() {
  return {
    params: Promise.resolve({
      invitationId: "invitation-1",
      slug: "matematica-pro",
    }),
  };
}

describe("Tribe invitation routes", () => {
  const previousBetterAuthUrl = process.env.BETTER_AUTH_URL;
  const invitation = {
    campaignName: null,
    channel: null,
    referrerHandle: null,
    createdAt: "2026-04-26T07:00:00.000Z",
    createdByName: "Grace Hopper",
    id: "invitation-1",
    invitationUrl: "https://tutribu.example.com/matematica-pro/invitar/token",
    subscriptionAssociation: { type: "current" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.BETTER_AUTH_URL = "https://canonical.tutribu.example.com";
    global.Response = MockJsonResponse as unknown as typeof Response;
    getAuthenticatedMember.mockResolvedValue({
      avatarFallback: "GH",
      email: "leader@example.com",
      id: "member-1",
      image: null,
      name: "Grace Hopper",
      role: "tribemate",
    });
    (createRequestModules as Mock).mockResolvedValue({
      auth: {
        useCases: {
          getAuthenticatedMember,
        },
      },
      tribes: {
        useCases: {
          createTribeInvitation,
          listTribeInvitations,
          revokeTribeInvitation,
          updateTribeInvitationReferralMetadata,
        },
      },
    });
  });

  afterEach(() => {
    if (previousBetterAuthUrl === undefined) {
      delete process.env.BETTER_AUTH_URL;
    } else {
      process.env.BETTER_AUTH_URL = previousBetterAuthUrl;
    }
  });

  it("lists active invitations", async () => {
    listTribeInvitations.mockResolvedValue([invitation]);

    const response = await GET(buildRequest(), buildTribeContext());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      invitations: [invitation],
    });
    expect(listTribeInvitations).toHaveBeenCalledWith({
      baseUrl: "https://canonical.tutribu.example.com",
      tribeSlug: "matematica-pro",
    });
  });

  it("creates an invitation with the configured public app origin", async () => {
    createTribeInvitation.mockResolvedValue({
      invitation,
      invitationUrl:
        "https://canonical.tutribu.example.com/matematica-pro/invitar/token",
      status: "created" as const,
    });

    const response = await POST(
      buildRequest(VALID_CREATE_BODY),
      buildTribeContext()
    );

    expect(response.status).toBe(201);
    expect(createTribeInvitation).toHaveBeenCalledWith({
      baseUrl: "https://canonical.tutribu.example.com",
      campaignName: undefined,
      channel: undefined,
      referrerHandle: undefined,
      subscriptionAssociation: { type: "current" },
      tribeSlug: "matematica-pro",
    });
    await expect(response.json()).resolves.toEqual({
      invitation,
      invitationUrl:
        "https://canonical.tutribu.example.com/matematica-pro/invitar/token",
      message: "Link de invitación creado.",
    });
  });

  it("returns a safe forbidden message when a member cannot create invitations", async () => {
    createTribeInvitation.mockResolvedValue({
      status: "forbidden" as const,
    });

    const response = await POST(
      buildRequest(VALID_CREATE_BODY),
      buildTribeContext()
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      message: "No tenés permisos para gestionar invitaciones.",
    });
  });

  it.each([
    ["invalid_association", "Elegí un plan válido en «Plan asociado».", 400],
    ["invalid_referral_metadata", "Revisá el canal, la campaña o el referente. Podés dejar esos datos vacíos.", 400],
    ["plan_unavailable", "Este plan ya no está disponible para invitaciones. Elegí otro plan asociado.", 409],
  ] as const)("returns the reason for a rejected invitation: %s", async (code, message, httpStatus) => {
    createTribeInvitation.mockResolvedValue({ status: code });

    const response = await POST(buildRequest(VALID_CREATE_BODY), buildTribeContext());

    expect(response.status).toBe(httpStatus);
    await expect(response.json()).resolves.toEqual({ message });
  });

  it("returns a specific setup message when invitation storage is not migrated", async () => {
    createTribeInvitation.mockResolvedValue({
      status: "setup_required" as const,
    });

    const response = await POST(
      buildRequest(VALID_CREATE_BODY),
      buildTribeContext()
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      message:
        "Las invitaciones todavía no están configuradas. Aplicá la migración de base de datos y volvé a intentar.",
    });
  });

  it("revokes an active invitation", async () => {
    revokeTribeInvitation.mockResolvedValue({
      status: "revoked" as const,
    });

    const response = await DELETE(buildRequest(), buildInvitationContext());

    expect(response.status).toBe(200);
    expect(revokeTribeInvitation).toHaveBeenCalledWith({
      invitationId: "invitation-1",
      tribeSlug: "matematica-pro",
    });
    await expect(response.json()).resolves.toEqual({
      message: "Invitación revocada.",
    });
  });

  it("updates referral metadata for an invitation", async () => {
    updateTribeInvitationReferralMetadata.mockResolvedValue({
      invitation: {
        ...invitation,
        campaignName: "Lanzamiento mayo",
        channel: "instagram",
        referrerHandle: "@partner",
      },
      status: "updated" as const,
    });

    const response = await PATCH(
      buildRequest({
        campaignName: "Lanzamiento mayo",
        channel: "instagram",
        referrerHandle: "@partner",
      }),
      buildInvitationContext()
    );

    expect(response.status).toBe(200);
    expect(updateTribeInvitationReferralMetadata).toHaveBeenCalledWith({
      baseUrl: "https://canonical.tutribu.example.com",
      campaignName: "Lanzamiento mayo",
      channel: "instagram",
      invitationId: "invitation-1",
      referrerHandle: "@partner",
      tribeSlug: "matematica-pro",
    });
    await expect(response.json()).resolves.toMatchObject({
      message: "Canal de referido actualizado.",
    });
  });

  it("rejects malformed referral metadata updates without clearing saved metadata", async () => {
    const response = await PATCH(
      buildMalformedJsonRequest(),
      buildInvitationContext()
    );

    expect(response.status).toBe(400);
    expect(updateTribeInvitationReferralMetadata).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual({
      message: "Revisá el canal, la campaña y el referente antes de guardar.",
    });
  });
});
