import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

const TIME_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** Relógio HH:mm:ss atualizado a cada segundo. */
@Injectable({ providedIn: 'root' })
export class ClockService {
  private readonly now = signal(new Date());

  readonly time = computed(() => TIME_FORMAT.format(this.now()));

  constructor() {
    const intervalId = setInterval(() => this.now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(intervalId));
  }
}
