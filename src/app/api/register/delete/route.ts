import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";

import { recordAuditLog } from "@/lib/audit";
import { authOptions } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { confirmed?: boolean };

    if (!body.confirmed) {
      return NextResponse.json(
        {
          error: "Deletion must be confirmed",
          message: "Please set confirmed: true to proceed with account deletion",
        },
        { status: 400 }
      );
    }

    // Find the registration
    const registration = await prisma.registration.findFirst({
      where: {
        gitHubId: session.user.id,
      },
    });

    if (!registration) {
      return NextResponse.json(
        { error: "No registration found" },
        { status: 404 }
      );
    }

    // Record deletion in audit log BEFORE deletion
    await recordAuditLog({
      registrationId: registration.id,
      action: "GDPR_ACCOUNT_DELETION",
      details: {
        deletedAt: new Date().toISOString(),
        deletionReason: "User requested account deletion under GDPR",
      },
      userAgent: request.headers.get("user-agent") || undefined,
    });

    // Anonymize the registration by clearing sensitive data
    await prisma.registration.update({
      where: {
        id: registration.id,
      },
      data: {
        gitHubUsername: `[DELETED-${Date.now()}]`,
        stellarAddress: `[DELETED-${Date.now()}]`,
        gitHubId: null,
        verified: false,
        readiness: "needs_wallet",
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Your account has been anonymized. Your data deletion is complete.",
        anonymizedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GDPR deletion failed:", error);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 }
    );
  }
}
