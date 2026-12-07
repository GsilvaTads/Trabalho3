import { ValidationError } from './errors.js';
import { ALL_CHANNELS, Channel } from './types.js';

export interface ContactProps {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  optOut: Channel[];
  createdAt: Date;
}

export class Contact {
  readonly id: number;
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly optOut: Channel[];
  readonly createdAt: Date;

  private constructor(props: ContactProps) {
    this.id = props.id;
    this.name = props.name;
    this.email = props.email;
    this.phone = props.phone;
    this.optOut = [...props.optOut];
    this.createdAt = props.createdAt;
  }

  static create(input: {
    id?: number;
    name: unknown;
    email?: unknown;
    phone?: unknown;
    optOut?: unknown;
    createdAt?: Date;
  }): Contact {
    if (typeof input.name !== 'string' || input.name.trim().length < 2) {
      throw new ValidationError('name é obrigatório (mínimo 2 caracteres)');
    }

    const email =
      input.email === undefined || input.email === null || input.email === ''
        ? null
        : String(input.email);

    const phone =
      input.phone === undefined || input.phone === null || input.phone === ''
        ? null
        : String(input.phone);

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ValidationError('email inválido');
    }

    if (phone && !/^\+\d{10,15}$/.test(phone)) {
      throw new ValidationError('phone deve estar no formato E.164 (ex.: +5551999998888)');
    }

    if (!email && !phone) {
      throw new ValidationError('informe ao menos email ou phone');
    }

    let optOut: Channel[] = [];
    if (input.optOut !== undefined) {
      if (
        !Array.isArray(input.optOut) ||
        input.optOut.some((c) => !ALL_CHANNELS.includes(c as Channel))
      ) {
        throw new ValidationError('optOut deve ser uma lista com: fake, sms, email');
      }
      optOut = Array.from(new Set(input.optOut as Channel[]));
    }

    return new Contact({
      id: input.id ?? 0,
      name: input.name.trim(),
      email,
      phone,
      optOut,
      createdAt: input.createdAt ?? new Date(),
    });
  }

  static reconstitute(props: ContactProps): Contact {
    return new Contact(props);
  }

  hasOptedOut(channel: Channel): boolean {
    return this.optOut.includes(channel);
  }
}