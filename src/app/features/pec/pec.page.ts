import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Badge } from 'primeng/badge';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Tab, TabList, Tabs } from 'primeng/tabs';
import { Textarea } from 'primeng/textarea';
import type { PecDetail, PecQuery } from '../../core/api/models';
import { PecApi } from '../../core/api/pec.api';
import { PecSummaryService } from '../../core/api/pec-summary.service';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PageHeader } from '../../shared/page-header';
import { PecComposeDialog } from './pec-compose-dialog';
import { PecDetailDialog } from './pec-detail-dialog';
import { PecTable } from './pec-table';

type View = 'smistare' | 'arrivo' | 'inviate' | 'sla' | 'errori';

const QUERIES: Record<View, PecQuery> = {
  smistare: { status: 'DA_CLASSIFICARE' },
  arrivo: { direction: 'IN' },
  inviate: { direction: 'OUT' },
  sla: { overdue: true },
  errori: { direction: 'OUT', status: 'ERRORE' },
};

/**
 * Posta PEC: le PEC ricevute arrivano già collegate alla pratica quando il gestionale la riconosce;
 * le altre restano "da smistare". Gli operatori non entrano nelle caselle.
 */
@Component({
  selector: 'app-pec-page',
  imports: [DatePipe, FormsModule, Badge, Button, Dialog, InputText, Message, Tab, TabList, Tabs, Textarea, PageHeader, PecComposeDialog, PecDetailDialog, PecTable],
  template: `
    <app-page-header title="Posta PEC" subtitle="PEC inviate e ricevute dalle caselle dello studio, collegate alle pratiche">
      @if (summary()?.fake && canSimulate) {
        <p-button label="Simula PEC in arrivo" icon="pi pi-flask" severity="secondary" [outlined]="true" (onClick)="openSimulate()" />
      }
      <p-button label="Leggi caselle" icon="pi pi-sync" severity="secondary" [outlined]="true" [loading]="polling()" (onClick)="poll()" />
      @if (canSend) {
        <p-button label="Nuova PEC" icon="pi pi-send" (onClick)="replyTo.set(null); composeOpen.set(true)" />
      }
    </app-page-header>

    @if (summary(); as s) {
      @if (s.fake) {
        <p-message severity="secondary" class="block" icon="pi pi-flask">Modalità di prova (PEC_FAKE): nessuna PEC esce davvero, le ricevute del gestore sono simulate.</p-message>
      }
      @if (s.lastError) {
        <p-message severity="warn" class="block">Ultima lettura delle caselle non riuscita: {{ s.lastError }}</p-message>
      }
      <p class="muted small check">
        <i class="pi pi-clock"></i>
        Caselle lette l'ultima volta: {{ s.lastCheckAt ? (s.lastCheckAt | date: 'dd/MM/yyyy HH:mm') : 'mai' }}
      </p>
    }

    <p-tabs [value]="view()" (valueChange)="setView($any($event))">
      <p-tablist>
        <p-tab value="smistare"><i class="pi pi-inbox"></i> Da smistare @if (summary()?.toClassify) {<p-badge [value]="summary()!.toClassify" severity="warn" />}</p-tab>
        <p-tab value="arrivo"><i class="pi pi-arrow-down-left"></i> In arrivo @if (summary()?.unread) {<p-badge [value]="summary()!.unread" />}</p-tab>
        <p-tab value="inviate"><i class="pi pi-arrow-up-right"></i> Inviate</p-tab>
        <p-tab value="sla"><i class="pi pi-clock"></i> Senza risposta oltre SLA @if (summary()?.overdue) {<p-badge [value]="summary()!.overdue" severity="danger" />}</p-tab>
        <p-tab value="errori"><i class="pi pi-exclamation-triangle"></i> Non consegnate @if (summary()?.failed) {<p-badge [value]="summary()!.failed" severity="danger" />}</p-tab>
      </p-tablist>
    </p-tabs>
    <div class="card">
      <p-message severity="secondary" class="hint">{{ hint() }}</p-message>
      <app-pec-table [query]="query()" [reload]="reload()" [showFrom]="view() !== 'inviate'" [empty]="empty()" (open)="openId.set($event)" />
    </div>

    <app-pec-detail-dialog [(pecId)]="openId" (changed)="refresh()" (reply)="startReply($event)" />
    <app-pec-compose-dialog [(visible)]="composeOpen" [replyTo]="replyTo()" (sent)="sent($event)" />

    <p-dialog header="Simula una PEC in arrivo" [(visible)]="simulateOpen" [modal]="true" [style]="{ width: '36rem' }" [draggable]="false">
      <p class="muted small">Arriva nella casella PEC finta e viene letta subito, come farebbe la lettura periodica. Per provare il collegamento automatico metti nell'oggetto il codice di una PEC inviata (es. RD-…) o nel testo un codice fiscale di un cliente.</p>
      <div class="form-grid">
        <div class="field span-12">
          <label for="ps-from">Mittente</label>
          <input pInputText id="ps-from" [(ngModel)]="sim.from" />
        </div>
        <div class="field span-12">
          <label for="ps-subject">Oggetto</label>
          <input pInputText id="ps-subject" [(ngModel)]="sim.subject" />
        </div>
        <div class="field span-12">
          <label for="ps-text">Testo</label>
          <textarea pTextarea id="ps-text" rows="5" [(ngModel)]="sim.text"></textarea>
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="simulateOpen = false" />
        <p-button label="Ricevi" icon="pi pi-download" [loading]="polling()" [disabled]="!sim.from || !sim.subject" (onClick)="simulate()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .block { display: block; margin-bottom: 0.75rem; }
    .check { margin: 0 0 0.75rem; }
    .small { font-size: 0.85rem; }
    .card { margin-top: 0.75rem; }
    .hint { display: block; margin-bottom: 0.75rem; }
    p-tab p-badge { margin-left: 0.35rem; }
  `,
})
export class PecPage {
  private readonly api = inject(PecApi);
  private readonly badge = inject(PecSummaryService);
  private readonly messages = inject(MessageService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected readonly view = signal<View>((inject(ActivatedRoute).snapshot.queryParamMap.get('vista') as View) || 'smistare');
  protected readonly query = computed(() => QUERIES[this.view()]);
  protected readonly reload = signal(0);
  protected readonly summary = this.badge.summary;
  /** `?apri=<id>` (es. dagli esiti delle automazioni) apre subito il dettaglio. */
  protected readonly openId = signal<string | null>(inject(ActivatedRoute).snapshot.queryParamMap.get('apri'));
  protected readonly composeOpen = signal(false);
  protected readonly replyTo = signal<PecDetail | null>(null);
  protected readonly polling = signal(false);
  protected readonly canSend = this.auth.can('pec.send');
  protected readonly canSimulate = this.auth.can('settings.manage');
  protected simulateOpen = false;
  protected sim = { from: '', subject: '', text: '' };

  protected readonly hint = computed(
    () =>
      ({
        smistare: 'PEC ricevute che il gestionale non ha saputo collegare a una pratica: aprile e scegli il cliente.',
        arrivo: 'Tutte le PEC ricevute. In grassetto quelle non ancora lette.',
        inviate: 'PEC inviate dal gestionale, con lo stato delle ricevute del gestore (accettazione, consegna).',
        sla: 'PEC inviate a creditori che non hanno ancora risposto entro lo SLA previsto.',
        errori: 'PEC non accettate o non consegnate: verifica l’indirizzo e reinvia.',
      })[this.view()],
  );
  protected readonly empty = computed(
    () => ({ smistare: 'Niente da smistare', arrivo: 'Nessuna PEC ricevuta', inviate: 'Nessuna PEC inviata', sla: 'Nessuna risposta in ritardo', errori: 'Nessuna PEC con errori' })[this.view()],
  );

  constructor() {
    this.badge.refresh();
    // Dalla campanella si può arrivare qui con la pagina già aperta: segue i parametri.
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((q) => {
        const v = q.get('vista') as View | null;
        if (v && v !== this.view()) this.view.set(v);
        const id = q.get('apri');
        if (id) this.openId.set(id);
      });
  }

  protected setView(v: View) {
    this.view.set(v);
    void this.router.navigate([], { queryParams: { vista: v }, replaceUrl: true });
  }

  protected refresh() {
    this.reload.update((n) => n + 1);
    this.badge.refresh();
  }

  protected poll() {
    this.polling.set(true);
    this.api.poll().subscribe({
      next: (r) => {
        this.polling.set(false);
        const parts = [`${r.messages} PEC ricevute`, `${r.receipts} ricevute del gestore`];
        this.messages.add({ severity: r.errors.length ? 'warn' : 'success', summary: 'Caselle lette', detail: [parts.join(', '), ...r.errors].join('\n'), life: 6000 });
        this.refresh();
      },
      error: (e) => {
        this.polling.set(false);
        this.messages.add({ severity: 'warn', summary: 'Lettura non riuscita', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected openSimulate() {
    this.sim = { from: 'contenzioso@pec.banca-esempio.it', subject: '', text: '' };
    this.simulateOpen = true;
  }

  protected simulate() {
    this.polling.set(true);
    this.api.fakeInbound(this.sim).subscribe({
      next: () => {
        this.polling.set(false);
        this.simulateOpen = false;
        this.messages.add({ severity: 'success', summary: 'PEC ricevuta' });
        this.refresh();
      },
      error: (e) => {
        this.polling.set(false);
        this.messages.add({ severity: 'warn', summary: 'Simulazione non riuscita', detail: apiErrorMessage(e), life: 8000 });
      },
    });
  }

  protected startReply(p: PecDetail) {
    this.openId.set(null);
    this.replyTo.set(p);
    this.composeOpen.set(true);
  }

  protected sent(p: PecDetail) {
    this.replyTo.set(null);
    this.messages.add({ severity: 'success', summary: 'PEC in invio', detail: p.subject });
    this.refresh();
  }
}
