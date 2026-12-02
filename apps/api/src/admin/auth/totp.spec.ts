import { generate } from "otplib";
import { newTotpSecret, TOTP_PERIOD, totpSetupInfo, verifyTotp } from "./totp.js";

const T = 1_796_000_000; // fixed clock

describe("TOTP", () => {
  const secret = newTotpSecret();
  const codeAt = (sec: number) => generate({ secret, epoch: sec, period: TOTP_PERIOD });

  it("accepts the current code and returns its time step", async () => {
    const step = await verifyTotp(secret, await codeAt(T), null, T);
    expect(step).toBe(BigInt(Math.floor(T / TOTP_PERIOD)));
  });

  it("tolerates one step of clock drift but not two", async () => {
    expect(await verifyTotp(secret, await codeAt(T - 30), null, T)).not.toBeNull();
    expect(await verifyTotp(secret, await codeAt(T + 30), null, T)).not.toBeNull();
    expect(await verifyTotp(secret, await codeAt(T - 90), null, T)).toBeNull();
  });

  it("refuses to accept the same code twice (replay)", async () => {
    const code = await codeAt(T);
    const step = await verifyTotp(secret, code, null, T);
    expect(await verifyTotp(secret, code, step, T + 5)).toBeNull();
    // the next period's code is fine
    expect(await verifyTotp(secret, await codeAt(T + 30), step, T + 30)).not.toBeNull();
  });

  it("rejects wrong codes", async () => {
    expect(await verifyTotp(secret, "000000", null, T)).toBeNull();
  });

  it("builds an otpauth URL and a QR data URL", async () => {
    const info = await totpSetupInfo(secret, "RPSC Admin", "a@b.co");
    expect(info.otpauthUrl).toMatch(/^otpauth:\/\/totp\/RPSC%20Admin:a%40b\.co\?/);
    expect(info.qrDataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });
});
