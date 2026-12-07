// src/adapters/secondary/SystemClock.ts
import { Clock } from '../../application/ports/Clock.js';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}