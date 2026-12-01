import { BadRequestException } from "@nestjs/common";
import { AVATAR_MIME_TYPES } from "@repo/types";
import sharp from "sharp";

export const AVATAR_SIZE = 256;

/**
 * Re-encodes any uploaded image to a 256×256 WebP. Re-encoding (rather than
 * storing the original) strips EXIF/GPS metadata and anything hidden in the
 * file, and the pixel limit stops decompression-bomb images.
 */
export async function processAvatar(file: { buffer: Buffer; mimetype: string }): Promise<Buffer> {
  if (!(AVATAR_MIME_TYPES as readonly string[]).includes(file.mimetype)) {
    throw new BadRequestException({
      code: "UNSUPPORTED_IMAGE",
      message: "Use a JPG, PNG or WebP image",
    });
  }
  try {
    return await sharp(file.buffer, { limitInputPixels: 40_000_000, failOn: "error" })
      .rotate() // respect EXIF orientation before metadata is dropped
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "attention" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new BadRequestException({
      code: "INVALID_IMAGE",
      message: "That file isn't a valid image",
    });
  }
}
