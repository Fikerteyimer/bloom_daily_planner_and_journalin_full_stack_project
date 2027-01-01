import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. Copy .env.example to .env.`);
  return value;
}

const encryptionKey = Buffer.from(required("JOURNAL_ENCRYPTION_KEY"), "hex");
if (encryptionKey.length !== 32) {
  throw new Error("JOURNAL_ENCRYPTION_KEY must be 64 hex characters (32 bytes).");
}

export const config = {
  mongoUrl: required("MONGODB_URI"),
  encryptionKey,
  port: Number(process.env.PORT ?? 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:3000",
  production: process.env.NODE_ENV === "production",
};
