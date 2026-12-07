
// src/use-cases/NotificationUseCases.ts
import { Contact } from '../domain/Contact.js';
import {
  DeliveryFailedError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from '../domain/errors.js';
import { Notification } from '../domain/Notification.js';
import {
  ALL_CHANNELS,
  Channel,
  MAX_NOTIFICATIONS_PER_MINUTE,
  NotificationStatus,
} from '../domain/types.js';
import { Clock } from '../application/ports/Clock.js';
import { ContactRepository } from '../application/ports/ContactRepository.js';
import {
  NotificationFilter,
  NotificationRepository,
} from '../application/ports/NotificationRepository.js';
import { NotificationSender } from '../application/ports/NotificationSender.js';

export interface SendNotificationsInput {
  contactId: unknown;
  channels: unknown;
  subject?: unknown;
  message: unknown;
}

export interface NotificationOutput {
  id: number;
  channel: Channel;
  subject: string | null;
  message: string;
  status: NotificationStatus;
  attempts: number;
  lastError: string | null;
  providerId: string | null;
  createdAt: Date;
  sentAt: Date | null;
  contactId: number;
}

function toNotificationOutput(n: Notification): NotificationOutput {
  return {
    id: n.id,
    channel: n.channel,
    subject: n.subject,
    message: n.message,
    status: n.status,
    attempts: n.attempts,
    lastError: n.lastError,
    providerId: n.providerId,
    createdAt: n.createdAt,
    sentAt: n.sentAt,
    contactId: n.contactId,
  };
}

export class SendNotificationsUseCase {
  private readonly sendersByChannel: Map<Channel, NotificationSender>;

  constructor(
    private readonly contactRepo: ContactRepository,
    private readonly notificationRepo: NotificationRepository,
    senders: NotificationSender[],
    private readonly clock: Clock
  ) {
    this.sendersByChannel = new Map(senders.map((s) => [s.channel, s]));
  }

  async execute(input: SendNotificationsInput): Promise<NotificationOutput[]> {
    const contactIdNum = Number(input.contactId);
    if (
      !input.contactId ||
      !Number.isInteger(contactIdNum) ||
      contactIdNum <= 0 ||
      !Array.isArray(input.channels) ||
      input.channels.length === 0 ||
      typeof input.message !== 'string' ||
      input.message.length === 0
    ) {
      throw new ValidationError('contactId, channels (lista) e message são obrigatórios');
    }

    for (const ch of input.channels) {
      if (!ALL_CHANNELS.includes(ch as Channel)) {
        throw new ValidationError(`canal desconhecido: ${ch}`);
      }
    }

    const contact = await this.contactRepo.findById(contactIdNum);
    if (!contact) {
      throw new NotFoundError('contato não encontrado');
    }

    const now = this.clock.now();
    const oneMinuteAgo = new Date(now.getTime() - 60 * 1000);
    const recentCount = await this.notificationRepo.countCreatedSince(contact.id, oneMinuteAgo);

    if (recentCount + input.channels.length > MAX_NOTIFICATIONS_PER_MINUTE) {
      throw new RateLimitError(
        `limite de ${MAX_NOTIFICATIONS_PER_MINUTE} notificações por minuto para este contato`
      );
    }

    const subject =
      input.subject === undefined || input.subject === null
        ? null
        : String(input.subject);

    const uniqueChannels = Array.from(new Set(input.channels as Channel[]));
    const outputs: NotificationOutput[] = [];

    for (const channel of uniqueChannels) {
      let notification = Notification.createAttempt({
        contact,
        channel,
        subject,
        message: input.message,
        createdAt: now,
      });

      notification = await this.notificationRepo.create(notification);

      if (notification.status === 'PENDING') {
        notification = await this.dispatchNotification(notification, contact, now);
        notification = await this.notificationRepo.update(notification);
      }

      outputs.push(toNotificationOutput(notification));
    }

    return outputs;
  }

  private async dispatchNotification(
    notification: Notification,
    contact: Contact,
    now: Date
  ): Promise<Notification> {
    const sender = this.sendersByChannel.get(notification.channel);
    if (!sender) {
      notification.markFailed(`nenhum provedor configurado para o canal ${notification.channel}`);
      return notification;
    }

    try {
      const result = await sender.send({
        notificationId: notification.id,
        contact,
        channel: notification.channel,
        subject: notification.subject,
        message: notification.message,
      });
      notification.markSent(result.providerId, now);
    } catch (err) {
      notification.markFailed((err as Error).message);
    }

    return notification;
  }
}

export class ListNotificationsUseCase {
  constructor(private readonly notificationRepo: NotificationRepository) {}

  async execute(filter?: NotificationFilter): Promise<NotificationOutput[]> {
    const items = await this.notificationRepo.list(filter);
    return items.map(toNotificationOutput);
  }
}

export class GetNotificationByIdUseCase {
  constructor(
    private readonly notificationRepo: NotificationRepository,
    private readonly contactRepo: ContactRepository
  ) {}

  async execute(id: number): Promise<
    NotificationOutput & {
      contact: {
        id: number;
        name: string;
        email: string | null;
        phone: string | null;
        optOut: string;
        createdAt: Date;
      } | null;
    }
  > {
    const n = await this.notificationRepo.findById(id);
    if (!n) {
      throw new NotFoundError('notificação não encontrada');
    }
    const contact = await this.contactRepo.findById(n.contactId);
    return {
      ...toNotificationOutput(n),
      contact: contact
        ? {
            id: contact.id,
            name: contact.name,
            email: contact.email,
            phone: contact.phone,
            optOut: contact.optOut.join(','),
            createdAt: contact.createdAt,
          }
        : null,
    };
  }
}

export class RetryNotificationUseCase {
  private readonly sendersByChannel: Map<Channel, NotificationSender>;

  constructor(
    private readonly notificationRepo: NotificationRepository,
    private readonly contactRepo: ContactRepository,
    senders: NotificationSender[],
    private readonly clock: Clock
  ) {
    this.sendersByChannel = new Map(senders.map((s) => [s.channel, s]));
  }

  async execute(id: number): Promise<{ notification: NotificationOutput; deliveryFailed: boolean }> {
    const notification = await this.notificationRepo.findById(id);
    if (!notification) {
      throw new NotFoundError('notificação não encontrada');
    }

    notification.assertCanRetry();

    const contact = await this.contactRepo.findById(notification.contactId);
    if (!contact) {
      throw new NotFoundError('contato não encontrado');
    }

    const ruleError = notification.revalidateForRetry(contact);
    if (ruleError) {
      throw new ValidationError(ruleError);
    }

    const now = this.clock.now();
    const sender = this.sendersByChannel.get(notification.channel);
    if (!sender) {
      notification.markFailed(`nenhum provedor configurado para o canal ${notification.channel}`);
      const updated = await this.notificationRepo.update(notification);
      return { notification: toNotificationOutput(updated), deliveryFailed: true };
    }

    try {
      const result = await sender.send({
        notificationId: notification.id,
        contact,
        channel: notification.channel,
        subject: notification.subject,
        message: notification.message,
      });
      notification.markSent(result.providerId, now);
      const updated = await this.notificationRepo.update(notification);
      return { notification: toNotificationOutput(updated), deliveryFailed: false };
    } catch (err) {
      notification.markFailed((err as Error).message);
      const updated = await this.notificationRepo.update(notification);
      throw new DeliveryFailedError(
        JSON.stringify({ notification: toNotificationOutput(updated), message: (err as Error).message })
      );
    }
  }
}