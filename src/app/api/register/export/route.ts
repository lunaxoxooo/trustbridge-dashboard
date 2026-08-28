import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";

import { recordAuditLog } from "@/lib/audit";
import { authOptions } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Fetch the registration associated with this user
    const registration = await prisma.registration.findFirst({
      where: {
        gitHubId: session.user.id,
      },
      include: {
        auditLog: {
          orderBy: {
            timestamp: "desc",
          },
          take: 50,
        },
      },
    });

    if (!registration) {
      return NextResponse.json(
        { error: "No registration found" },
        { status: 404 }
      );
    }

    // Build the data export
    const exportData = {
      exportDate: new Date().toISOString(),
      registration: {
        id: registration.id,
        gitHubId: registration.gitHubId,
        gitHubUsername: registration.gitHubUsername,
        stellarAddress: registration.stellarAddress,
        createdAt: registration.createdAt,
        updatedAt: registration.updatedAt,
        readiness: registration.readiness,
        verified: registration.verified,
      },
      auditLog: registration.auditLog.map((log) => ({
        action: log.action,
        details: log.details,
        timestamp: log.timestamp,
        userAgent: log.userAgent,
      })),
    };

    // Record the export in audit log
    await recordAuditLog({
      registrationId: registration.id,
      action: "GDPR_DATA_EXPORT",
      details: {
        exportedAt: new Date().toISOString(),
        exportSize: JSON.stringify(exportData).length,
      },
      userAgent: request.headers.get("user-agent") || undefined,
    });

    // Return as JSON for download
    return NextResponse.json(exportData, {
      headers: {
        "Content-Disposition": `attachment; filename="trustbridge-data-export-${new Date().toISOString().slice(0, 10)}.json"`,
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error("GDPR export failed:", error);
    return NextResponse.json(
      { error: "Failed to export data" },
      { status: 500 }
    );
  }
}
