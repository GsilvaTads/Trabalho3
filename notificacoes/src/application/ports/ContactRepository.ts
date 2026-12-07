import { Contact } from '../../domain/Contact.js';

export interface ContactRepository {
  create(contact: Contact): Promise<Contact>;
  findById(id: number): Promise<Contact | null>;
  listAll(): Promise<Contact[]>;
}