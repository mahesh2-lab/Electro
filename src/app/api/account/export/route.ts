import { getCurrentSession } from "../../../../utils/auth";
import { exportAccountData } from "../../../../lib/accountPrivacy";
import { rateLimit, rateLimitResponse } from "../../../../lib/apiSecurity";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return Response.json({ error: "Authentication required." }, { status: 401, headers: privateHeaders });
    }
    const retry = rateLimit("account-export", session.user.id, 3);
    if (retry) return rateLimitResponse(retry);
    const data = await exportAccountData(session.user.id);
    if (!data) {
      return Response.json({ error: "Account not found." }, { status: 404, headers: privateHeaders });
    }
    return Response.json(data, {
      headers: {
        ...privateHeaders,
        "Content-Disposition": 'attachment; filename="cirkit-account-data.json"',
      },
    });
  } catch {
    return Response.json({ error: "Could not export account data. Please try again." }, { status: 500, headers: privateHeaders });
  }
}
