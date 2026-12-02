import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";

export const TOTP_PERIOD = 30;

export function newTotpSecret(): string {
  return generateSecret();
}

export async function totpSetupInfo(secret: string, issuer: string, account: string) {
  const otpauthUrl = generateURI({ issuer, label: account, secret, period: TOTP_PERIOD });
  // QR rendered on our server (no third-party QR service sees the secret).
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 240 });
  return { otpauthUrl, qrDataUrl };
}

/**
 * Verifies a 6-digit code, allowing ±1 step (30 s) of clock drift.
 * `lastStep` makes codes single-use: a code (or an older one) that was
 * already accepted can't be replayed by someone watching over a shoulder.
 * Returns the accepted time step to store, or null.
 */
export async function verifyTotp(
  secret: string,
  code: string,
  lastStep: bigint | null,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<bigint | null> {
  const result = await verify({
    secret,
    token: code,
    period: TOTP_PERIOD,
    epoch: nowSec,
    epochTolerance: TOTP_PERIOD,
    afterTimeStep: lastStep === null ? undefined : Number(lastStep),
  });
  if (!result.valid) return null;
  return BigInt(Math.floor(nowSec / TOTP_PERIOD) + result.delta);
}
