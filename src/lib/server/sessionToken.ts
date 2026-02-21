import { createHmac, randomBytes } from "node:crypto";

interface SessionTokenPayload {
  sid: string;
  exp: number;
}

const SESSION_SECRET = process.env.WOONHEE_SESSION_SECRET ?? randomBytes(32).toString("hex");

const sign = (rawPayload: string): string => {
  return createHmac("sha256", SESSION_SECRET).update(rawPayload).digest("base64url");
};

export const createSessionToken = (sid: string, ttlMs: number): string => {
  const payload: SessionTokenPayload = {
    sid,
    exp: Date.now() + ttlMs,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign(encodedPayload);
  return `${encodedPayload}.${signature}`;
};

export const verifySessionToken = (token: string): SessionTokenPayload | null => {
  const [encodedPayload, signature] = token.split(".");
  if (!encodedPayload || !signature) {
    return null;
  }

  const expectedSignature = sign(encodedPayload);
  if (signature !== expectedSignature) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    if (typeof payload.sid !== "string" || typeof payload.exp !== "number") {
      return null;
    }

    if (payload.exp <= Date.now()) {
      return null;
    }

    return payload as SessionTokenPayload;
  } catch {
    return null;
  }
};
