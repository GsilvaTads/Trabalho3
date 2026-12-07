// src/adapters/secondary/CryptoIdGenerator.ts
import crypto from 'node:crypto';
import { IdGenerator } from '../../application/ports/IdGenerator.js';

export class CryptoIdGenerator implements IdGenerator {
  uuid(): string {
    return crypto.randomUUID();
  }
}