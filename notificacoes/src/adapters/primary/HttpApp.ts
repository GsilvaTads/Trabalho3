// src/adapters/primary/HttpApp.ts
import express, { Express, Request, Response } from 'express';
import {
  ConflictError,
  DeliveryFailedError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from '../../domain/errors.js';
import { ALL_CHANNELS, Channel, NotificationStatus } from '../../domain/types.js';
import {
  CreateContactUseCase,
  GetContactByIdUseCase,
  ListContactsUseCase,
} from '../../use-cases/ContactUseCases.js';
import {
  GetNotificationByIdUseCase,
  ListNotificationsUseCase,
  RetryNotificationUseCase,
  SendNotificationsUseCase,
} from '../../use-cases/NotificationUseCases.js';
import { FakeNotificationSender } from '../secondary/Senders.js';

export interface HttpControllers {
  createContact: CreateContactUseCase;
  listContacts: ListContactsUseCase;
  getContactById: GetContactByIdUseCase;
  sendNotifications: SendNotificationsUseCase;
  listNotifications: ListNotificationsUseCase;
  getNotificationById: GetNotificationByIdUseCase;
  retryNotification: RetryNotificationUseCase;
  fakeSender: FakeNotificationSender;
}

function handleError(err: unknown, res: Response): Response {
  if (err instanceof ValidationError) {
    return res.status(400).json({ error: err.message });
  }
  if (err instanceof NotFoundError) {
    return res.status(404).json({ error: err.message });
  }
  if (err instanceof ConflictError) {
    return res.status(409).json({ error: err.message });
  }
  if (err instanceof RateLimitError) {
    return res.status(429).json({ error: err.message });
  }
  if (err instanceof DeliveryFailedError) {
    try {
      const parsed = JSON.parse(err.message) as { notification?: unknown };
      return res.status(502).json(parsed.notification ?? { error: 'falha no envio' });
    } catch {
      return res.status(502).json({ error: 'falha no envio' });
    }
  }
  return res.status(500).json({ error: 'erro interno do servidor' });
}

export function createHttpApp(controllers: HttpControllers): Express {
  const app = express();
  app.use(express.json());

  app.post('/contacts', async (req: Request, res: Response) => {
    try {
      const created = await controllers.createContact.execute(req.body ?? {});
      return res.status(201).json(created);
    } catch (err) {
      return handleError(err, res);
    }
  });

  app.get('/contacts', async (_req: Request, res: Response) => {
    try {
      const list = await controllers.listContacts.execute();
      return res.json(list);
    } catch (err) {
      return handleError(err, res);
    }
  });

  app.get('/contacts/:id', async (req: Request, res: Response) => {
    try {
      const contact = await controllers.getContactById.execute(Number(req.params.id));
      return res.json(contact);
    } catch (err) {
      return handleError(err, res);
    }
  });

  app.post('/notifications', async (req: Request, res: Response) => {
    try {
      const created = await controllers.sendNotifications.execute(req.body ?? {});
      return res.status(201).json(created);
    } catch (err) {
      return handleError(err, res);
    }
  });

  app.get('/notifications', async (req: Request, res: Response) => {
    try {
      const statusRaw = req.query.status ? String(req.query.status).toUpperCase() : undefined;
      const channelRaw = req.query.channel ? String(req.query.channel) : undefined;
      const contactIdRaw = req.query.contactId ? Number(req.query.contactId) : undefined;

      const list = await controllers.listNotifications.execute({
        status: statusRaw as NotificationStatus | undefined,
        channel:
          channelRaw && ALL_CHANNELS.includes(channelRaw as Channel)
            ? (channelRaw as Channel)
            : undefined,
        contactId: contactIdRaw !== undefined && !Number.isNaN(contactIdRaw) ? contactIdRaw : undefined,
      });
      return res.json(list);
    } catch (err) {
      return handleError(err, res);
    }
  });

  app.get('/notifications/:id', async (req: Request, res: Response) => {
    try {
      const item = await controllers.getNotificationById.execute(Number(req.params.id));
      return res.json(item);
    } catch (err) {
      return handleError(err, res);
    }
  });

  app.post('/notifications/:id/retry', async (req: Request, res: Response) => {
    try {
      const result = await controllers.retryNotification.execute(Number(req.params.id));
      return res.json(result.notification);
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(422).json({ error: err.message });
      }
      return handleError(err, res);
    }
  });

  app.get('/fake-inbox/:contactId', (req: Request, res: Response) => {
    const items = controllers.fakeSender.getInboxByContact(Number(req.params.contactId));
    return res.json(items);
  });

  return app;
}