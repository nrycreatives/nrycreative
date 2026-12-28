import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { attachDatabasePool } from "@neon/functions";
import { Hono } from "hono";
import { jwtVerify, createRemoteJWKSet } from "jose";
import pg from "pg";

const firebaseProjectId = process.env.FIREBASE_PROJECT_ID || "portfolio-4c7f6";
const firebaseAdminUids = new Set(
  (process.env.FIREBASE_ADMIN_UIDS || "").split(",").map((uid) => uid.trim()).filter(Boolean)
);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");
if (firebaseAdminUids.size === 0) throw new Error("FIREBASE_ADMIN_UIDS is required.");

const pool = new pg.Pool({ connectionString: databaseUrl, max: 5 });
attachDatabasePool(pool);

const s3 = new S3Client({ forcePathStyle: true });
const firebaseJwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

const app = new Hono();

app.use("*", async (context, next) => {
  context.header("Access-Control-Allow-Origin", "*");
  context.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
  context.header("Access-Control-Allow-Methods", "GET, PUT, OPTIONS");
  if (context.req.method === "OPTIONS") return context.body(null, 204);
  await next();
});

app.get("/", (context) => context.json({
  service: "Portfolio project storage",
  routes: ["GET /portfolio", "PUT /portfolio"]
}));

app.get("/portfolio", async (context) => {
  const result = await pool.query(
    "SELECT content FROM portfolio_content WHERE id = 'current'"
  );
  if (!result.rows.length) return context.json({ error: "Portfolio content not found." }, 404);
  return context.json(result.rows[0].content);
});

app.put("/portfolio", async (context) => {
  const authError = await requireFirebaseAdmin(context.req.raw);
  if (authError) {
    return context.json({ error: authError.message }, authError.status);
  }
  const content = await context.req.json();
  if (!content || typeof content !== "object") {
    return context.json({ error: "Invalid portfolio content." }, 400);
  }

  const projects = content?.work?.projects;
  if (!Array.isArray(projects)) {
    return context.json({ error: "Portfolio projects must be an array." }, 400);
  }

  for (const project of projects) {
    if (!/^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(project.image || "")) {
      continue;
    }
    const match = project.image.match(/^data:(image\/(?:jpeg|png|webp|gif|avif));base64,(.+)$/i);
    if (!match) continue;
    const contentType = match[1].toLowerCase();
    const body = Buffer.from(match[2], "base64");
    if (body.length > 5 * 1024 * 1024) {
      return context.json({ error: "Project images must be 5 MB or smaller." }, 400);
    }
    const extension = contentType === "image/jpeg" ? "jpg" : contentType.split("/")[1];
    const projectId = String(project.id || "project").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80) || "project";
    const key = `projects/${projectId}/cover.${extension}`;
    await s3.send(new PutObjectCommand({
      Bucket: "projectimages",
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=86400"
    }));
    project.image = `${process.env.AWS_ENDPOINT_URL_S3}/projectimages/${key}`;
  }

  await pool.query(
    `INSERT INTO portfolio_content (id, content, updated_at)
     VALUES ('current', $1::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE
     SET content = EXCLUDED.content, updated_at = NOW()`,
    [JSON.stringify(content)]
  );
  return context.json(content);
});

async function requireFirebaseAdmin(request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return { status: 401, message: "Firebase sign-in is required." };
  }
  let claims;
  try {
    const result = await jwtVerify(
      authorization.slice("Bearer ".length),
      firebaseJwks,
      {
        issuer: `https://securetoken.google.com/${firebaseProjectId}`,
        audience: firebaseProjectId
      }
    );
    claims = result.payload;
  } catch {
    return { status: 401, message: "Invalid Firebase sign-in." };
  }

  const uid = String(claims.sub || "");
  if (!uid) {
    return { status: 401, message: "Invalid Firebase identity." };
  }
  if (!firebaseAdminUids.has(uid)) {
    return { status: 403, message: "This Firebase account is not an administrator." };
  }
  return null;
}

export default app;