import { createHmac, randomBytes } from "node:crypto";

interface SessionTokenPayload {
  exp: number;
  sid: string;
}

const SESSION_SECRET_BYTE_SIZE = 32;
const SESSION_SECRET =
  process.env.WOONHEE_SESSION_SECRET ?? randomBytes(SESSION_SECRET_BYTE_SIZE).toString("hex");

const sign = (rawPayload: string): string =>
  createHmac("sha256", SESSION_SECRET).update(rawPayload).digest("base64url");

const decodeJsonPayload = (encodedPayload: string): unknown | null => {
  try {
    return JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
};

const isSessionTokenPayload = (payload: unknown): payload is SessionTokenPayload => {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  const candidate = payload as Record<string, unknown>;
  return typeof candidate.sid === "string" && typeof candidate.exp === "number";
};

const parsePayload = (encodedPayload: string): SessionTokenPayload | null => {
  const decoded = decodeJsonPayload(encodedPayload);
  return isSessionTokenPayload(decoded) ? decoded : null;
};

export const createSessionToken = (sid: string, ttlMs: number): string => {
  const payload: SessionTokenPayload = {
    exp: Date.now() + ttlMs,
    sid,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign(encodedPayload);
  return `${encodedPayload}.${signature}`;
};

export const verifySessionToken = (token: string): SessionTokenPayload | null => {
  const [encodedPayload, signature] = token.split(".");
  if (!encodedPayload || !signature || sign(encodedPayload) !== signature) {
    return null;
  }

  const payload = parsePayload(encodedPayload);
  if (!payload || payload.exp <= Date.now()) {
    return null;
  }

  return payload;
};
