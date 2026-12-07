import { Contact } from './Contact.js';
import { ConflictError } from './errors.js';
import {
  Channel,
  MAX_RETRY_ATTEMPTS,
  NotificationStatus,
  SMS_MAX_LENGTH,
} from './types.js';

export interface NotificationProps {
  id: number;
  contactId: number;
  channel: Channel;
  subject: string | null;
  message: string;
  status: NotificationStatus;
  attempts: number;
  lastError: string | null;
  providerId: string | null;
  createdAt: Date;
  sentAt: Date | null;
}

export class Notification {
  readonly id: number;
  readonly contactId: number;
  readonly channel: Channel;
  readonly subject: string | null;
  readonly message: string;
  private _status: NotificationStatus;
  private _attempts: number;
  private _lastError: string | null;
  private _providerId: string | null;
  readonly createdAt: Date;
  private _sentAt: Date | null;

  private constructor(props: NotificationProps) {
    this.id = props.id;
    this.contactId = props.contactId;
    this.channel = props.channel;
    this.subject = props.subject;
    this.message = props.message;
    this._status = props.status;
    this._attempts = props.attempts;
    this._lastError = props.lastError;
    this._providerId = props.providerId;
    this.createdAt = props.createdAt;
    this._sentAt = props.sentAt;
  }

  get status(): NotificationStatus {
    return this._status;
  }

  get attempts(): number {
    return this._attempts;
  }

  get lastError(): string | null {
    return this._lastError;
  }

  get providerId(): string | null {
    return this._providerId;
  }

  get sentAt(): Date | null {
    return this._sentAt;
  }

  static validateForContact(
    contact: Contact,
    channel: Channel,
    message: string,
    subject: string | null
  ): string | null {
    if (contact.hasOptedOut(channel)) {
      return `contato optou por não receber ${channel}`;
    }
    if (channel === 'sms' && !contact.phone) {
      return 'contato não possui telefone';
    }
    if (channel === 'sms' && message.length > SMS_MAX_LENGTH) {
      return `mensagem de SMS não pode passar de ${SMS_MAX_LENGTH} caracteres`;
    }
    if (channel === 'email' && !contact.email) {
      return 'contato não possui email';
    }
    if (channel === 'email' && !subject) {
      return 'email exige subject';
    }
    return null;
  }

  static createAttempt(params: {
    id?: number;
    contact: Contact;
    channel: Channel;
    subject: string | null;
    message: string;
    createdAt: Date;
  }): Notification {
    const validationError = Notification.validateForContact(
      params.contact,
      params.channel,
      params.message,
      params.subject
    );

    return new Notification({
      id: params.id ?? 0,
      contactId: params.contact.id,
      channel: params.channel,
      subject: params.subject,
      message: params.message,
      status: validationError ? 'FAILED' : 'PENDING',
      attempts: 0,
      lastError: validationError,
      providerId: null,
      createdAt: params.createdAt,
      sentAt: null,
    });
  }

  static reconstitute(props: NotificationProps): Notification {
    return new Notification(props);
  }

  assertCanRetry(maxAttempts = MAX_RETRY_ATTEMPTS): void {
    if (this._status === 'SENT') {
      throw new ConflictError('notificação já foi enviada');
    }
    if (this._attempts >= maxAttempts) {
      throw new ConflictError(`número máximo de tentativas (${maxAttempts}) atingido`);
    }
  }

  revalidateForRetry(contact: Contact): string | null {
    return Notification.validateForContact(contact, this.channel, this.message, this.subject);
  }

  markSent(providerId: string, sentAt: Date): void {
    this._status = 'SENT';
    this._attempts += 1;
    this._providerId = providerId;
    this._sentAt = sentAt;
    this._lastError = null;
  }

  markFailed(errorMessage: string): void {
    this._status = 'FAILED';
    this._attempts += 1;
    this._lastError = errorMessage;
  }
}