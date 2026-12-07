import {
  NotificationSender,
  SendPayload,
  SendResult,
} from '../../application/ports/NotificationSender.js';
import { Channel } from '../../domain/types.js';

export class WhatsAppSender implements NotificationSender {
  readonly channel = 'whatsapp' as unknown as Channel;

  constructor(private readonly latencyMs = 120) {}

  async send(payload: SendPayload): Promise<SendResult> {
    if (this.latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    }

    const destino = payload.contact.phone ?? payload.contact.name;
    const providerId = `wa-${Date.now()}`;
    console.log(`[WHATSAPP] para ${destino}: ${payload.message}`);

    return { providerId };
  }
}