// src/use-cases/ContactUseCases.ts
import { Contact } from '../domain/Contact.js';
import { NotFoundError } from '../domain/errors.js';
import { Channel } from '../domain/types.js';
import { Clock } from '../application/ports/Clock.js';
import { ContactRepository } from '../application/ports/ContactRepository.js';

export interface CreateContactInput {
  name: unknown;
  email?: unknown;
  phone?: unknown;
  optOut?: unknown;
}

export interface ContactOutput {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  optOut: Channel[];
  createdAt: Date;
}

function toContactOutput(contact: Contact): ContactOutput {
  return {
    id: contact.id,
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    optOut: [...contact.optOut],
    createdAt: contact.createdAt,
  };
}

export class CreateContactUseCase {
  constructor(
    private readonly contactRepo: ContactRepository,
    private readonly clock: Clock
  ) {}

  async execute(input: CreateContactInput): Promise<ContactOutput> {
    const contact = Contact.create({
      name: input.name,
      email: input.email,
      phone: input.phone,
      optOut: input.optOut,
      createdAt: this.clock.now(),
    });

    const saved = await this.contactRepo.create(contact);
    return toContactOutput(saved);
  }
}

export class ListContactsUseCase {
  constructor(private readonly contactRepo: ContactRepository) {}

  async execute(): Promise<ContactOutput[]> {
    const list = await this.contactRepo.listAll();
    return list.map(toContactOutput);
  }
}

export class GetContactByIdUseCase {
  constructor(private readonly contactRepo: ContactRepository) {}

  async execute(id: number): Promise<ContactOutput> {
    const contact = await this.contactRepo.findById(id);
    if (!contact) {
      throw new NotFoundError('contato não encontrado');
    }
    return toContactOutput(contact);
  }
}