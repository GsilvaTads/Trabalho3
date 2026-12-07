import { Notification } from '../../domain/Notification.js';
import { Channel, NotificationStatus } from '../../domain/types.js';

export interface NotificationFilter {
  status?: NotificationStatus;
  channel?: Channel;
  contactId?: number;
}

export interface NotificationRepository {
  create(notification: Notification): Promise<Notification>;
  update(notification: Notification): Promise<Notification>;
  findById(id: number): Promise<Notification | null>;
  list(filter?: NotificationFilter): Promise<Notification[]>;
  countCreatedSince(contactId: number, since: Date): Promise<number>;
}