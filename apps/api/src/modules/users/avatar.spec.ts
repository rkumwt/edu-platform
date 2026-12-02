import sharp from "sharp";
import { AVATAR_SIZE, processAvatar } from "./avatar.js";

describe("processAvatar", () => {
  it("converts to a square WebP", async () => {
    const png = await sharp({
      create: { width: 800, height: 400, channels: 3, background: "#3366ff" },
    })
      .png()
      .toBuffer();
    const out = await processAvatar({ buffer: png, mimetype: "image/png" });
    const meta = await sharp(out).metadata();
    expect(meta).toMatchObject({ format: "webp", width: AVATAR_SIZE, height: AVATAR_SIZE });
  });

  it("strips metadata", async () => {
    const jpg = await sharp({
      create: { width: 300, height: 300, channels: 3, background: "#000" },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Copyright: "secret-gps-owner" } } })
      .toBuffer();
    const out = await processAvatar({ buffer: jpg, mimetype: "image/jpeg" });
    expect(out.includes(Buffer.from("secret-gps-owner"))).toBe(false);
  });

  it("rejects unsupported types and garbage", async () => {
    await expect(
      processAvatar({ buffer: Buffer.from("x"), mimetype: "image/gif" }),
    ).rejects.toMatchObject({
      response: { code: "UNSUPPORTED_IMAGE" },
    });
    await expect(
      processAvatar({ buffer: Buffer.from("not an image"), mimetype: "image/png" }),
    ).rejects.toMatchObject({
      response: { code: "INVALID_IMAGE" },
    });
  });
});
