import { graphFetch, type GraphConfig } from "../graph";
import type { MailAdapter } from "./interface";

/** Microsoft Graph mail from a shared mailbox (Mail.Send / Mail.Read scoped via application access policy). */
export function createGraphMail(cfg: GraphConfig & { mailbox: string }): MailAdapter {
  const box = encodeURIComponent(cfg.mailbox);
  return {
    mode: "live",
    async sendMail(m) {
      await graphFetch(cfg, `/users/${box}/sendMail`, {
        method: "POST",
        body: JSON.stringify({
          message: {
            subject: m.subject,
            body: { contentType: "HTML", content: m.html },
            toRecipients: m.to.map((a) => ({ emailAddress: { address: a } })),
            ccRecipients: (m.cc ?? []).map((a) => ({ emailAddress: { address: a } })),
            attachments: (m.attachments ?? []).map((a) => ({
              "@odata.type": "#microsoft.graph.fileAttachment",
              name: a.filename,
              contentType: a.contentType,
              contentBytes: Buffer.from(a.bytes).toString("base64"),
            })),
          },
          saveToSentItems: true,
        }),
      });
      return { id: `graph:${Date.now()}` };
    },
    async listInbox(filter) {
      const q: string[] = [];
      if (filter.since) q.push(`receivedDateTime ge ${filter.since.toISOString()}`);
      const res = (await graphFetch(
        cfg,
        `/users/${box}/mailFolders/inbox/messages?$top=50&$select=id,from,subject,receivedDateTime,body${q.length ? `&$filter=${encodeURIComponent(q.join(" and "))}` : ""}`,
        { headers: { Prefer: 'outlook.body-content-type="text"' } },
      )) as { value: Array<{ id: string; from: { emailAddress: { address: string } }; subject: string; receivedDateTime: string; body: { content: string } }> };
      return res.value
        .map((v) => ({ id: v.id, from: v.from.emailAddress.address, subject: v.subject, receivedAt: v.receivedDateTime, bodyText: v.body.content }))
        .filter(
          (m) =>
            (!filter.fromContains || m.from.toLowerCase().includes(filter.fromContains.toLowerCase())) &&
            (!filter.subjectContains || m.subject.toLowerCase().includes(filter.subjectContains.toLowerCase())),
        );
    },
  };
}
