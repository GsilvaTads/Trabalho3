// src/adapters/secondary/InMemoryRepositories.ts
import { Contact } from '../../domain/Contact.js';
import { Notification } from '../../domain/Notification.js';
import { ContactRepository } from '../../application/ports/ContactRepository.js';
import {
  NotificationFilter,
  NotificationRepository,
} from '../../application/ports/NotificationRepository.js';

function cloneContactWithId(contact: Contact, id: number): Contact {
  return Contact.reconstitute({
    id,
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    optOut: [...contact.optOut],
    createdAt: contact.createdAt,
  });
}

function cloneNotificationWithId(notification: Notification, id: number): Notification {
  return Notification.reconstitute({
    id,
    contactId: notification.contactId,
    channel: notification.channel,
    subject: notification.subject,
    message: notification.message,
    status: notification.status,
    attempts: notification.attempts,
    lastError: notification.lastError,
    providerId: notification.providerId,
    createdAt: notification.createdAt,
    sentAt: notification.sentAt,
  });
}

export class InMemoryContactRepository implements ContactRepository {
  private nextId = 1;
  private readonly items: Contact[] = [];

  async create(contact: Contact): Promise<Contact> {
    const saved = cloneContactWithId(contact, this.nextId++);
    this.items.push(saved);
    return cloneContactWithId(saved, saved.id);
  }

  async findById(id: number): Promise<Contact | null> {
    const found = this.items.find((c) => c.id === id);
    return found ? cloneContactWithId(found, found.id) : null;
  }

  async listAll(): Promise<Contact[]> {
    return [...this.items]
      .sort((a, b) => a.id - b.id)
      .map((c) => cloneContactWithId(c, c.id));
  }
}

export class InMemoryNotificationRepository implements NotificationRepository {
  private nextId = 1;
  private readonly items: Notification[] = [];

  async create(notification: Notification): Promise<Notification> {
    const saved = cloneNotificationWithId(notification, this.nextId++);
    this.items.push(saved);
    return cloneNotificationWithId(saved, saved.id);
  }

  async update(notification: Notification): Promise<Notification> {
    const idx = this.items.findIndex((n) => n.id === notification.id);
    const updated = cloneNotificationWithId(notification, notification.id);
    if (idx >= 0) {
      this.items[idx] = updated;
    } else {
      this.items.push(updated);
    }
    return cloneNotificationWithId(updated, updated.id);
  }

  async findById(id: number): Promise<Notification | null> {
    const found = this.items.find((n) => n.id === id);
    return found ? cloneNotificationWithId(found, found.id) : null;
  }

  async list(filter?: NotificationFilter): Promise<Notification[]> {
    return this.items
      .filter((n) => {
        if (filter?.status && n.status !== filter.status) return false;
        if (filter?.channel && n.channel !== filter.channel) return false;
        if (filter?.contactId !== undefined && n.contactId !== filter.contactId) return false;
        return true;
      })
      .sort((a, b) => b.id - a.id)
      .map((n) => cloneNotificationWithId(n, n.id));
  }

  async countCreatedSince(contactId: number, since: Date): Promise<number> {
    return this.items.filter(
      (n) => n.contactId === contactId && n.createdAt.getTime() >= since.getTime()
    ).length;
  }
}