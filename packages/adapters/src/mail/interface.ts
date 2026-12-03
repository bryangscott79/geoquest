export interface OutboundMail {
  from?: string;
  to: string[];
  cc?: string[];
  subject: string;
  html: string;
  text?: string;
  attachments?: Array<{ filename: string; contentType: string; bytes: Uint8Array }>;
}

export interface InboxMessage {
  id: string;
  from: string;
  subject: string;
  receivedAt: string;
  bodyText: string;
}

export interface MailAdapter {
  readonly mode: "mock" | "live";
  sendMail(m: OutboundMail): Promise<{ id: string; location?: string }>;
  listInbox(filter: { fromContains?: string; subjectContains?: string; since?: Date }): Promise<InboxMessage[]>;
}
