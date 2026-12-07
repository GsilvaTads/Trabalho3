// src/adapters/secondary/PrismaRepositories.ts
import { PrismaClient } from '@prisma/client';
import { Contact } from '../../domain/Contact.js';
import { Notification } from '../../domain/Notification.js';
import { Channel, NotificationStatus } from '../../domain/types.js';
import { ContactRepository } from '../../application/ports/ContactRepository.js';
import {
  NotificationFilter,
  NotificationRepository,
} from '../../application/ports/NotificationRepository.js';

function parseOptOut(raw: string): Channel[] {
  if (!raw) return [];
  return raw.split(',').filter(Boolean) as Channel[];
}

function toDomainContact(row: {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  optOut: string;
  createdAt: Date;
}): Contact {
  return Contact.reconstitute({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    optOut: parseOptOut(row.optOut),
    createdAt: row.createdAt,
  });
}

function toDomainNotification(row: {
  id: number;
  contactId: number;
  channel: string;
  subject: string | null;
  message: string;
  status: string;
  attempts: number;
  lastError: string | null;
  providerId: string | null;
  createdAt: Date;
  sentAt: Date | null;
}): Notification {
  return Notification.reconstitute({
    id: row.id,
    contactId: row.contactId,
    channel: row.channel as Channel,
    subject: row.subject,
    message: row.message,
    status: row.status as NotificationStatus,
    attempts: row.attempts,
    lastError: row.lastError,
    providerId: row.providerId,
    createdAt: row.createdAt,
    sentAt: row.sentAt,
  });
}

export class PrismaContactRepository implements ContactRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(contact: Contact): Promise<Contact> {
    const created = await this.prisma.contact.create({
      data: {
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        optOut: contact.optOut.join(','),
        createdAt: contact.createdAt,
      },
    });
    return toDomainContact(created);
  }

  async findById(id: number): Promise<Contact | null> {
    const row = await this.prisma.contact.findUnique({ where: { id } });
    return row ? toDomainContact(row) : null;
  }

  async listAll(): Promise<Contact[]> {
    const rows = await this.prisma.contact.findMany({ orderBy: { id: 'asc' } });
    return rows.map(toDomainContact);
  }
}

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(notification: Notification): Promise<Notification> {
    const created = await this.prisma.notification.create({
      data: {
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
      },
    });
    return toDomainNotification(created);
  }

  async update(notification: Notification): Promise<Notification> {
    const updated = await this.prisma.notification.update({
      where: { id: notification.id },
      data: {
        status: notification.status,
        attempts: notification.attempts,
        lastError: notification.lastError,
        providerId: notification.providerId,
        sentAt: notification.sentAt,
      },
    });
    return toDomainNotification(updated);
  }

  async findById(id: number): Promise<Notification | null> {
    const row = await this.prisma.notification.findUnique({ where: { id } });
    return row ? toDomainNotification(row) : null;
  }

  async list(filter?: NotificationFilter): Promise<Notification[]> {
    const where: {
      status?: string;
      channel?: string;
      contactId?: number;
    } = {};

    if (filter?.status) where.status = filter.status;
    if (filter?.channel) where.channel = filter.channel;
    if (filter?.contactId !== undefined) where.contactId = filter.contactId;

    const rows = await this.prisma.notification.findMany({
      where,
      orderBy: { id: 'desc' },
    });
    return rows.map(toDomainNotification);
  }

  async countCreatedSince(contactId: number, since: Date): Promise<number> {
    return this.prisma.notification.count({
      where: {
        contactId,
        createdAt: { gte: since },
      },
    });
  }
}