import { SetMetadata } from "@nestjs/common";

export const RAW_RESPONSE = "rawResponse";

/**
 * Skip the `{ data }` envelope for this handler, e.g. payment-gateway
 * webhooks or anything a third party expects in its own format.
 */
export const RawResponse = () => SetMetadata(RAW_RESPONSE, true);
