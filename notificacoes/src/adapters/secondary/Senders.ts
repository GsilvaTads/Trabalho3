// src/adapters/secondary/Senders.ts
import { Clock } from '../../application/ports/Clock.js';
import { IdGenerator } from '../../application/ports/IdGenerator.js';
import {
  NotificationSender,
  SendPayload,
  SendResult,
} from '../../application/ports/NotificationSender.js';
import { Channel } from '../../domain/types.js';

export interface FakeInboxMessage {
  id: string;
  contactId: number;
  subject: string | null;
  message: string;
  receivedAt: Date;
}

export class FakeNotificationSender implements NotificationSender {
  readonly channel: Channel = 'fake';
  private readonly inbox: FakeInboxMessage[] = [];

  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly clock: Clock
  ) {}

  async send(payload: SendPayload): Promise<SendResult> {
    const providerId = 'fake-' + this.idGenerator.uuid();
    this.inbox.push({
      id: providerId,
      contactId: payload.contact.id,
      subject: payload.subject,
      message: payload.message,
      receivedAt: this.clock.now(),
    });
    return { providerId };
  }

  getInboxByContact(contactId: number): FakeInboxMessage[] {
    return this.inbox.filter((m) => m.contactId === contactId);
  }
}

export class ConsoleSmsSender implements NotificationSender {
  readonly channel: Channel = 'sms';

  constructor(
    private readonly failureRate: number,
    private readonly idGenerator: IdGenerator,
    private readonly randomFn: () => number = () => Math.random(),
    private readonly latencyMs = 150
  ) {}

  async send(payload: SendPayload): Promise<SendResult> {
    if (this.latencyMs > 0) {
      await new Promise((r) => setTimeout(r, this.latencyMs));
    }
    if (this.randomFn() < this.failureRate) {
      throw new Error('operadora de SMS indisponível');
    }
    const providerId = 'sms-' + this.idGenerator.uuid().slice(0, 8);
    console.log(`[SMS] para ${payload.contact.phone}: ${payload.message}`);
    return { providerId };
  }
}

export class ConsoleEmailSender implements NotificationSender {
  readonly channel: Channel = 'email';

  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly latencyMs = 300
  ) {}

  async send(payload: SendPayload): Promise<SendResult> {
    if (this.latencyMs > 0) {
      await new Promise((r) => setTimeout(r, this.latencyMs));
    }
    const providerId = `<${this.idGenerator.uuid()}@notificacoes.local>`;
    console.log(
      `[EMAIL] From: no-reply@notificacoes.local\n        To: ${payload.contact.name} <${payload.contact.email}>\n        Subject: ${payload.subject}\n\n        ${payload.message}`
    );
    return { providerId };
  }
}