import { mkdir, writeFile, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { InboxMessage, MailAdapter } from "./interface";

/**
 * Mock mail: writes each message to <storage>/outbox/*.eml (open in any mail client),
 * reads "inbox" messages from <storage>/inbox/*.json — drop a ConstructConnect alert there to test parsing.
 */
export function createMockMail(storageRoot: string): MailAdapter {
  const outbox = path.join(storageRoot, "outbox");
  const inbox = path.join(storageRoot, "inbox");
  return {
    mode: "mock",
    async sendMail(m) {
      await mkdir(outbox, { recursive: true });
      const id = randomUUID();
      const eml = [
        `From: ${m.from ?? "groundwork@localhost"}`,
        `To: ${m.to.join(", ")}`,
        m.cc?.length ? `Cc: ${m.cc.join(", ")}` : "",
        `Subject: ${m.subject}`,
        `Date: ${new Date().toUTCString()}`,
        `Message-ID: <${id}@groundwork.local>`,
        "MIME-Version: 1.0",
        "Content-Type: text/html; charset=utf-8",
        "",
        m.html,
      ]
        .filter(Boolean)
        .join("\r\n");
      const file = path.join(outbox, `${new Date().toISOString().replace(/[:.]/g, "-")}_${id.slice(0, 8)}.eml`);
      await writeFile(file, eml);
      return { id, location: file };
    },
    async listInbox(filter) {
      let files: string[] = [];
      try {
        files = (await readdir(inbox)).filter((f) => f.endsWith(".json"));
      } catch {
        return [];
      }
      const msgs: InboxMessage[] = [];
      for (const f of files) msgs.push(JSON.parse(await readFile(path.join(inbox, f), "utf8")) as InboxMessage);
      return msgs.filter(
        (m) =>
          (!filter.fromContains || m.from.toLowerCase().includes(filter.fromContains.toLowerCase())) &&
          (!filter.subjectContains || m.subject.toLowerCase().includes(filter.subjectContains.toLowerCase())) &&
          (!filter.since || new Date(m.receivedAt) >= filter.since),
      );
    },
  };
}
