import { createHash } from "node:crypto";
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
  context.header("Access-Control-Allow-Methods", "GET, PUT, POST, OPTIONS");
  if (context.req.method === "OPTIONS") return context.body(null, 204);
  await next();
});

app.get("/", (context) => context.json({
  service: "Portfolio project storage",
  routes: ["GET /portfolio", "GET /admin/status", "GET /admin/notifications", "POST /projects/:projectId/share", "PUT /portfolio"]
}));

app.get("/admin/status", async (context) => {
  const authError = await requireFirebaseAdmin(context.req.raw);
  if (authError) {
    return context.json({ error: authError.message }, authError.status);
  }
  return context.json({ authorized: true });
});

app.get("/admin/notifications", async (context) => {
  const authError = await requireFirebaseAdmin(context.req.raw);
  if (authError) return context.json({ error: authError.message }, authError.status);

  const [portfolioResult, likesResult, commentsResult, sharesResult] = await Promise.all([
    pool.query("SELECT content FROM portfolio_content WHERE id = 'current'"),
    pool.query("SELECT project_id, created_at FROM project_likes ORDER BY created_at DESC LIMIT 100"),
    pool.query("SELECT project_id, display_name, message, created_at FROM project_comments ORDER BY created_at DESC LIMIT 100"),
    pool.query("SELECT project_id, created_at FROM project_shares ORDER BY created_at DESC LIMIT 100")
  ]);
  const projects = portfolioResult.rows[0]?.content?.work?.projects || [];
  const projectsById = new Map(projects.map((project) => [project.id, project]));
  const notifications = [];

  likesResult.rows.forEach((like) => {
    const project = projectsById.get(like.project_id);
    if (!project) return;
    notifications.push({ type: "like", projectId: like.project_id, projectTitle: project.title, createdAt: like.created_at });
  });
  commentsResult.rows.forEach((comment) => {
    const project = projectsById.get(comment.project_id);
    if (!project) return;
    notifications.push({
      type: "comment",
      projectId: comment.project_id,
      projectTitle: project.title,
      displayName: comment.display_name,
      message: comment.message,
      createdAt: comment.created_at
    });
  });
  sharesResult.rows.forEach((share) => {
    const project = projectsById.get(share.project_id);
    if (!project) return;
    notifications.push({
      type: "share",
      projectId: share.project_id,
      projectTitle: project.title,
      createdAt: share.created_at
    });
  });
  projects.forEach((project) => {
    const createdAt = Date.parse(project.createdAt || "");
    if (!Number.isFinite(createdAt)) return;
    notifications.push({ type: "project", projectId: project.id, projectTitle: project.title, createdAt: new Date(createdAt).toISOString() });
  });
  const services = portfolioResult.rows[0]?.content?.services?.items || [];
  services.forEach((service) => {
    const createdAt = Date.parse(service.createdAt || "");
    if (!service.id || !Number.isFinite(createdAt)) return;
    notifications.push({
      type: "service",
      serviceId: service.id,
      serviceTitle: service.title,
      createdAt: new Date(createdAt).toISOString()
    });
  });

  notifications.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return context.json({ notifications: notifications.slice(0, 100) });
});

app.get("/portfolio", async (context) => {
  const result = await pool.query(
    "SELECT content FROM portfolio_content WHERE id = 'current'"
  );
  if (!result.rows.length) return context.json({ error: "Portfolio content not found." }, 404);
  return context.json(result.rows[0].content);
});

app.get("/interactions", async (context) => {
  const projectIds = (context.req.query("projectIds") || "").split(",").filter(Boolean);
  const visitorId = context.req.query("visitorId") || "";
  if (!projectIds.length || projectIds.length > 50 || projectIds.some((id) => !isValidProjectId(id)) || !isValidVisitorId(visitorId)) {
    return context.json({ error: "Invalid project interaction request." }, 400);
  }
  const existingProjectIds = await getExistingProjectIds(projectIds);
  const stats = Object.fromEntries(existingProjectIds.map((id) => [id, {
    likeCount: 0,
    liked: false,
    comments: []
  }]));
  if (existingProjectIds.length) {
    const likes = await pool.query(
      `SELECT project_id, COUNT(*)::int AS like_count,
              BOOL_OR(visitor_id = $2) AS liked
       FROM project_likes
       WHERE project_id = ANY($1::text[])
       GROUP BY project_id`,
      [existingProjectIds, visitorId]
    );
    for (const row of likes.rows) {
      stats[row.project_id].likeCount = row.like_count;
      stats[row.project_id].liked = row.liked;
    }

    const comments = await pool.query(
      `SELECT project_id, display_name, message, created_at
       FROM (
         SELECT project_id, display_name, message, created_at,
                ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY created_at DESC) AS position
         FROM project_comments
         WHERE project_id = ANY($1::text[])
       ) recent
       WHERE position <= 20
       ORDER BY project_id, created_at DESC`,
      [existingProjectIds]
    );
    for (const row of comments.rows) {
      stats[row.project_id].comments.push({
        displayName: row.display_name,
        message: row.message,
        createdAt: row.created_at
      });
    }
  }
  return context.json(stats);
});

app.post("/projects/:projectId/like", async (context) => {
  const projectId = context.req.param("projectId");
  if (!isValidProjectId(projectId)) {
    return context.json({ error: "Invalid project." }, 400);
  }
  let body;
  try {
    body = await context.req.json();
  } catch {
    return context.json({ error: "Request body must be valid JSON." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return context.json({ error: "Invalid like request." }, 400);
  }
  const visitorId = String(body.visitorId || "");
  if (!isValidVisitorId(visitorId) || typeof body.liked !== "boolean") {
    return context.json({ error: "Invalid like request." }, 400);
  }
  if (!(await projectExists(projectId))) {
    return context.json({ error: "Project not found." }, 404);
  }

  if (body.liked) {
    await pool.query(
      "INSERT INTO project_likes (project_id, visitor_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [projectId, visitorId]
    );
  } else {
    await pool.query(
      "DELETE FROM project_likes WHERE project_id = $1 AND visitor_id = $2",
      [projectId, visitorId]
    );
  }
  const result = await pool.query(
    `SELECT COUNT(*)::int AS like_count,
            COALESCE(BOOL_OR(visitor_id = $2), FALSE) AS liked
     FROM project_likes
     WHERE project_id = $1`,
    [projectId, visitorId]
  );
  return context.json({ likeCount: result.rows[0].like_count, liked: result.rows[0].liked });
});

app.post("/projects/:projectId/share", async (context) => {
  const projectId = context.req.param("projectId");
  if (!isValidProjectId(projectId)) {
    return context.json({ error: "Invalid project." }, 400);
  }
  let body;
  try {
    body = await context.req.json();
  } catch {
    return context.json({ error: "Request body must be valid JSON." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return context.json({ error: "Invalid share request." }, 400);
  }
  const visitorId = String(body.visitorId || "");
  if (!isValidVisitorId(visitorId)) {
    return context.json({ error: "Invalid visitor identifier." }, 400);
  }
  if (!(await projectExists(projectId))) {
    return context.json({ error: "Project not found." }, 404);
  }
  const recentShares = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM project_shares
     WHERE visitor_id = $1 AND created_at > NOW() - INTERVAL '10 minutes'`,
    [visitorId]
  );
  if (recentShares.rows[0].count >= 10) {
    return context.json({ error: "Please wait a few minutes before sharing again." }, 429);
  }
  const result = await pool.query(
    `INSERT INTO project_shares (project_id, visitor_id)
     VALUES ($1, $2)
     RETURNING created_at`,
    [projectId, visitorId]
  );
  return context.json({ createdAt: result.rows[0].created_at }, 201);
});

app.post("/projects/:projectId/comments", async (context) => {
  const projectId = context.req.param("projectId");
  if (!isValidProjectId(projectId)) {
    return context.json({ error: "Invalid project." }, 400);
  }
  let body;
  try {
    body = await context.req.json();
  } catch {
    return context.json({ error: "Request body must be valid JSON." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return context.json({ error: "Invalid comment request." }, 400);
  }
  const visitorId = String(body.visitorId || "");
  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!isValidVisitorId(visitorId) || displayName.length < 1 || displayName.length > 40 || message.length < 1 || message.length > 500) {
    return context.json({ error: "Enter a name (up to 40 characters) and comment (up to 500 characters)." }, 400);
  }
  if (!(await projectExists(projectId))) {
    return context.json({ error: "Project not found." }, 404);
  }
  const recentComments = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM project_comments
     WHERE visitor_id = $1 AND created_at > NOW() - INTERVAL '10 minutes'`,
    [visitorId]
  );
  if (recentComments.rows[0].count >= 5) {
    return context.json({ error: "Please wait a few minutes before posting another comment." }, 429);
  }
  const result = await pool.query(
    `INSERT INTO project_comments (project_id, visitor_id, display_name, message)
     VALUES ($1, $2, $3, $4)
     RETURNING display_name, message, created_at`,
    [projectId, visitorId, displayName, message]
  );
  const comment = result.rows[0];
  return context.json({
    displayName: comment.display_name,
    message: comment.message,
    createdAt: comment.created_at
  }, 201);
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
  if (!content.profile || typeof content.profile !== "object" || Array.isArray(content.profile)) {
    return context.json({ error: "Portfolio profile is missing or invalid." }, 400);
  }
  for (const field of ["photo", "logo", "phone"]) {
    if (typeof content.profile[field] === "undefined") content.profile[field] = "";
    if (typeof content.profile[field] !== "string") {
      const label = field === "logo" ? "Header logo" : field === "phone" ? "Telephone number" : "Profile photo";
      const requirement = field === "phone" ? "a string" : "a URL or uploaded image";
      return context.json({ error: `${label} must be ${requirement}.` }, 400);
    }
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

  for (const field of ["photo", "logo"]) {
    const image = content.profile[field];
    if (!image.startsWith("data:")) continue;
    const label = field === "logo" ? "Header logo" : "Profile photo";
    const match = image.match(/^data:(image\/(?:jpeg|png|webp|gif|avif));base64,([A-Za-z0-9+/]+={0,2})$/i);
    if (!match) {
      return context.json({ error: `${label} must be a valid JPEG, PNG, WEBP, GIF, or AVIF image.` }, 400);
    }
    const contentType = match[1].toLowerCase();
    const body = Buffer.from(match[2], "base64");
    if (body.length > 5 * 1024 * 1024) {
      return context.json({ error: `${label} must be 5 MB or smaller.` }, 400);
    }
    const extension = contentType === "image/jpeg" ? "jpg" : contentType.split("/")[1];
    const version = createHash("sha256").update(body).digest("hex");
    const key = `${field === "logo" ? "logos" : "profile"}/${version}.${extension}`;
    await s3.send(new PutObjectCommand({
      Bucket: "projectimages",
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable"
    }));
    content.profile[field] = `${process.env.AWS_ENDPOINT_URL_S3}/projectimages/${key}`;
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

function isValidProjectId(projectId) {
  return /^[A-Za-z0-9_-]{1,80}$/.test(projectId);
}

function isValidVisitorId(visitorId) {
  return /^[A-Za-z0-9_-]{16,80}$/.test(visitorId);
}

async function getExistingProjectIds(projectIds) {
  const result = await pool.query(
    `SELECT project->>'id' AS id
     FROM portfolio_content,
          jsonb_array_elements(content->'work'->'projects') AS project
     WHERE content->'work'->'projects' IS NOT NULL
       AND project->>'id' = ANY($1::text[])`,
    [projectIds]
  );
  return result.rows.map((row) => row.id);
}

async function projectExists(projectId) {
  const result = await pool.query(
    `SELECT EXISTS (
       SELECT 1
       FROM portfolio_content,
            jsonb_array_elements(content->'work'->'projects') AS project
       WHERE content->'work'->'projects' IS NOT NULL
         AND project->>'id' = $1
     ) AS exists`,
    [projectId]
  );
  return result.rows[0].exists;
}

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
