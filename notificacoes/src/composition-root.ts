// src/composition-root.ts
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { createHttpApp } from './adapters/primary/HttpApp.js';
import { CryptoIdGenerator } from './adapters/secondary/CryptoIdGenerator.js';
import {
  InMemoryContactRepository,
  InMemoryNotificationRepository,
} from './adapters/secondary/InMemoryRepositories.js';
import {
  PrismaContactRepository,
  PrismaNotificationRepository,
} from './adapters/secondary/PrismaRepositories.js';
import {
  ConsoleEmailSender,
  ConsoleSmsSender,
  FakeNotificationSender,
} from './adapters/secondary/Senders.js';
import { SystemClock } from './adapters/secondary/SystemClock.js';
import { ContactRepository } from './application/ports/ContactRepository.js';
import { NotificationRepository } from './application/ports/NotificationRepository.js';
import {
  CreateContactUseCase,
  GetContactByIdUseCase,
  ListContactsUseCase,
} from './use-cases/ContactUseCases.js';
import {
  GetNotificationByIdUseCase,
  ListNotificationsUseCase,
  RetryNotificationUseCase,
  SendNotificationsUseCase,
} from './use-cases/NotificationUseCases.js';
import { WhatsAppSender } from './adapters/secondary/WhatsAppSender.js';

export interface AppConfig {
  port: number;
  smsFailureRate: number;
  useInMemory: boolean;
  databaseUrl?: string;
}

export function readConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = env.PORT ? Number(env.PORT) : 3007;
  const smsFailureRate = env.SMS_FAILURE_RATE ? Number(env.SMS_FAILURE_RATE) : 0.2;
  const useInMemory = env.STORAGE_DRIVER === 'memory';
  const databaseUrl = env.DATABASE_URL;

  if (!useInMemory && !databaseUrl) {
    throw new Error('DATABASE_URL não definida');
  }

  return { port, smsFailureRate, useInMemory, databaseUrl };
}

export function buildApplication(config: AppConfig) {
  const clock = new SystemClock();
  const idGenerator = new CryptoIdGenerator();

  let contactRepo: ContactRepository;
  let notificationRepo: NotificationRepository;

  if (config.useInMemory) {
    contactRepo = new InMemoryContactRepository();
    notificationRepo = new InMemoryNotificationRepository();
  } else {
    const prisma = new PrismaClient({
      adapter: new PrismaBetterSqlite3({ url: config.databaseUrl! }),
    });
    contactRepo = new PrismaContactRepository(prisma);
    notificationRepo = new PrismaNotificationRepository(prisma);
  }

  const fakeSender = new FakeNotificationSender(idGenerator, clock);
  const smsSender = new ConsoleSmsSender(config.smsFailureRate, idGenerator);
  const emailSender = new ConsoleEmailSender(idGenerator);
  const whatsAppSender = new WhatsAppSender();
  const senders = [fakeSender, smsSender, emailSender];

  const createContact = new CreateContactUseCase(contactRepo, clock);
  const listContacts = new ListContactsUseCase(contactRepo);
  const getContactById = new GetContactByIdUseCase(contactRepo);

  const sendNotifications = new SendNotificationsUseCase(
    contactRepo,
    notificationRepo,
    senders,
    clock
  );
  const listNotifications = new ListNotificationsUseCase(notificationRepo);
  const getNotificationById = new GetNotificationByIdUseCase(notificationRepo, contactRepo);
  const retryNotification = new RetryNotificationUseCase(
    notificationRepo,
    contactRepo,
    senders,
    clock
  );

  const app = createHttpApp({
    createContact,
    listContacts,
    getContactById,
    sendNotifications,
    listNotifications,
    getNotificationById,
    retryNotification,
    fakeSender,
  });

  return {
    app,
    useCases: {
      createContact,
      listContacts,
      getContactById,
      sendNotifications,
      listNotifications,
      getNotificationById,
      retryNotification,
    },
    adapters: {
      contactRepo,
      notificationRepo,
      fakeSender,
      smsSender,
      emailSender,
      clock,
      idGenerator,
    },
  };
}