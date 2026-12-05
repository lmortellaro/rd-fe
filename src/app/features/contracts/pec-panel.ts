import { Component, computed, inject, input, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import type { PecDetail } from '../../core/api/models';
import { PecSummaryService } from '../../core/api/pec-summary.service';
import { AuthService } from '../../core/auth/auth.service';
import { PecComposeDialog } from '../pec/pec-compose-dialog';
import { PecDetailDialog } from '../pec/pec-detail-dialog';
import { PecTable } from '../pec/pec-table';

/** PEC del contratto: inviate ai creditori e ricevute (già collegate o smistate a mano). */
@Component({
  selector: 'app-pec-panel',
  imports: [Button, PecComposeDialog, PecDetailDialog, PecTable],
  template: `
    <div class="head">
      <p class="muted">
        Le PEC partono dalla casella dello studio con il codice della pratica nell'oggetto: le risposte dei creditori arrivano qui da sole, con gli allegati
        nei documenti.
      </p>
      @if (canSend && sendable()) {
        <p-button label="Nuova PEC" icon="pi pi-send" (onClick)="replyTo.set(null); composeOpen.set(true)" />
      }
    </div>
    <app-pec-table [query]="query()" [reload]="reload()" [showPractice]="false" empty="Nessuna PEC per questo contratto" (open)="openId.set($event)" />
    <app-pec-detail-dialog [(pecId)]="openId" (changed)="changed()" (reply)="startReply($event)" />
    <app-pec-compose-dialog [(visible)]="composeOpen" [contractId]="contractId()" [replyTo]="replyTo()" (sent)="sent()" />
  `,
  styles: `
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem 1rem; flex-wrap: wrap; }
    .head p { flex: 1 1 24rem; }
    .head p { margin: 0 0 0.75rem; }
    .head p-button { flex-shrink: 0; }
  `,
})
export class PecPanel {
  private readonly messages = inject(MessageService);
  private readonly summary = inject(PecSummaryService);

  readonly contractId = input.required<string>();
  /** Contratto attivo: sospesi, receduti e annullati non inviano PEC (il BE lo verifica comunque). */
  readonly sendable = input(true);

  protected readonly query = computed(() => ({ contractId: this.contractId() }));
  protected readonly reload = signal(0);
  protected readonly openId = signal<string | null>(null);
  protected readonly composeOpen = signal(false);
  protected readonly replyTo = signal<PecDetail | null>(null);
  protected readonly canSend = inject(AuthService).can('pec.send');

  protected changed() {
    this.reload.update((n) => n + 1);
    this.summary.refresh();
  }

  protected startReply(p: PecDetail) {
    this.openId.set(null);
    this.replyTo.set(p);
    this.composeOpen.set(true);
  }

  protected sent() {
    this.messages.add({ severity: 'success', summary: 'PEC in invio' });
    this.changed();
  }
}
