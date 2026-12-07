import { Contact } from '../../domain/Contact.js';
import { Channel } from '../../domain/types.js';

export interface SendPayload {
  notificationId: number;
  contact: Contact;
  channel: Channel;
  subject: string | null;
  message: string;
}

export interface SendResult {
  providerId: string;
}

export interface NotificationSender {
  readonly channel: Channel;
  send(payload: SendPayload): Promise<SendResult>;
}