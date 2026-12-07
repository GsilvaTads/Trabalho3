export type Channel = 'fake' | 'sms' | 'email';
export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED';

export const ALL_CHANNELS: readonly Channel[] = ['fake', 'sms', 'email'];
export const MAX_RETRY_ATTEMPTS = 3;
export const MAX_NOTIFICATIONS_PER_MINUTE = 5;
export const SMS_MAX_LENGTH = 160;