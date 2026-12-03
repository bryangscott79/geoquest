import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** Website inquiry webhook: POST /api/ingest/website with header x-groundwork-signature: sha256=<hex>. */
export const WebsiteInquirySchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  company: z.string().optional(),
  phone: z.string().optional(),
  projectName: z.string().optional(),
  city: z.string().optional(),
  state: z.string().max(2).optional(),
  bidDate: z.string().optional(),
  message: z.string().default(""),
  estSqFt: z.number().optional(),
});
export type WebsiteInquiry = z.infer<typeof WebsiteInquirySchema>;

export function signPayload(secret: string, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

export function verifySignature(secret: string, body: string, header: string | null): boolean {
  if (!header || !secret) return false;
  const expected = Buffer.from(signPayload(secret, body));
  const got = Buffer.from(header);
  return expected.length === got.length && timingSafeEqual(expected, got);
}
