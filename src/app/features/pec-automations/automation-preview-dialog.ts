import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AutoComplete, type AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Tag } from 'primeng/tag';
import { ContractsApi } from '../../core/api/contracts.api';
import { LENDER_KIND_LABELS, PEC_TEXT_SOURCE_LABELS } from '../../core/api/labels';
import type { ContractListItem, PecAutomation, PlannedPec } from '../../core/api/models';
import { PecAutomationsApi } from '../../core/api/pec-automations.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';

/** Anteprima di un'automazione su un contratto: destinatari, testi compilati, allegati; esecuzione manuale. */
@Component({
  selector: 'app-automation-preview-dialog',
  imports: [FormsModule, AutoComplete, Button, Dialog, Tag],
  template: `
    <p-dialog [header]="'Anteprima · ' + (automation()?.name ?? '')" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [style]="{ width: 'min(96rem, 95vw)' }" [maximizable]="true" [draggable]="false">
      <div class="pick">
        <label for="ap-contract">Contratto</label>
        <p-autocomplete
          inputId="ap-contract"
          [(ngModel)]="contract"
          [suggestions]="suggestions()"
          (completeMethod)="search($event)"
          (onSelect)="load()"
          optionLabel="number"
          [minQueryLength]="2"
          [delay]="250"
          appendTo="body"
          placeholder="Numero di contratto o cliente…"
          class="ac"
        >
          <ng-template #item let-c><span>{{ c.number }}</span> <small class="muted">{{ c.client.displayName }}</small></ng-template>
        </p-autocomplete>
        @if (plan(); as list) {
          <span class="muted">{{ toSend() }} da inviare · {{ list.length - toSend() }} non inviabili</span>
        }
      </div>

      @if (plan(); as list) {
        @if (!list.length) {
          <p class="muted">Nessun destinatario per questo contratto.</p>
        } @else {
          <div class="layout">
            <ul class="recipients">
              @for (p of list; track p.lender.id) {
                <li [class.on]="selected() === p" (click)="selected.set(p)">
                  <div class="row">
                    <strong>{{ p.lender.name }}</strong>
                    <span class="grow"></span>
                    @if (p.status === 'DA_INVIARE') {
                      <p-tag value="Da inviare" severity="success" />
                    } @else {
                      <p-tag [value]="p.status === 'SALTATA' ? 'Saltata' : 'Errore'" [severity]="p.status === 'SALTATA' ? 'warn' : 'danger'" />
                    }
                  </div>
                  <small class="muted">
                    {{ kindLabels[p.lender.kind] }} · {{ p.lender.pec ?? 'senza PEC' }} · SLA {{ p.lender.slaDays }} gg
                  </small>
                  @if (p.reason) {
                    <small class="reason">{{ p.reason }}</small>
                  } @else {
                    <small>{{ p.templateName }} <span class="muted">· {{ p.textSource ? sourceLabels[p.textSource] : '' }}</span></small>
                  }
                  @if (p.positions.length) {
                    <small class="muted">Posizioni: {{ positionsOf(p) }}</small>
                  }
                  @if (p.attachments.length) {
                    <small class="muted"><i class="pi pi-paperclip"></i> {{ attachmentsOf(p) }}</small>
                  }
                </li>
              }
            </ul>
            <div class="mail">
              @if (selected(); as s) {
                @if (s.html) {
                  <div class="subject"><span class="muted">Oggetto</span> {{ s.subject }}</div>
                  <iframe class="frame" sandbox="" [srcdoc]="safeHtml()" [title]="'Testo per ' + s.lender.name"></iframe>
                } @else {
                  <div class="empty muted">{{ s.reason }}</div>
                }
              }
            </div>
          </div>
        }
      } @else {
        <p class="muted hint">Scegli un contratto per vedere a chi scriverebbe l'automazione e con quale testo. Non parte nulla finché non premi «Esegui ora».</p>
      }

      <ng-template #footer>
        <p-button label="Chiudi" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Esegui ora su questo contratto" icon="pi pi-send" [disabled]="!toSend()" [loading]="running()" (onClick)="run()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .pick { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 1rem; }
    .pick label { font-weight: 500; }
    .ac { min-width: 22rem; }
    .hint { padding: 2rem 0; text-align: center; }
    .layout { display: grid; grid-template-columns: minmax(18rem, 0.8fr) minmax(0, 1.4fr); gap: 1rem; min-height: 55vh; }
    @media (max-width: 1000px) { .layout { grid-template-columns: minmax(0, 1fr); } }
    .recipients { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; overflow: auto; max-height: 68vh; }
    .recipients li { display: flex; flex-direction: column; gap: 0.2rem; padding: 0.6rem 0.75rem; border: 1px solid var(--p-surface-200); border-radius: 8px; cursor: pointer; }
    .recipients li.on { border-color: var(--p-primary-color); background: var(--p-primary-50); }
    .row { display: flex; align-items: center; gap: 0.5rem; }
    .grow { flex: 1; }
    .reason { color: var(--p-orange-700); }
    .mail { display: flex; flex-direction: column; gap: 0.5rem; }
    .subject { padding: 0.5rem 0.75rem; border: 1px solid var(--p-surface-200); border-radius: 8px; background: var(--p-surface-50); }
    .subject .muted { margin-right: 0.4rem; }
    .frame { flex: 1; min-height: 50vh; width: 100%; border: 1px solid var(--p-surface-200); border-radius: 8px; background: var(--p-surface-0); }
    .empty { flex: 1; display: flex; align-items: center; justify-content: center; border: 1px dashed var(--p-surface-300); border-radius: 8px; }
  `,
})
export class AutomationPreviewDialog {
  private readonly api = inject(PecAutomationsApi);
  private readonly contractsApi = inject(ContractsApi);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  readonly visible = model(false);
  readonly automation = input<PecAutomation | null>(null);
  readonly executed = output<void>();

  protected contract: ContractListItem | null = null;
  protected readonly suggestions = signal<ContractListItem[]>([]);
  protected readonly plan = signal<PlannedPec[] | null>(null);
  protected readonly selected = signal<PlannedPec | null>(null);
  protected readonly running = signal(false);
  protected readonly kindLabels = LENDER_KIND_LABELS as Record<string, string>;
  protected readonly sourceLabels = PEC_TEXT_SOURCE_LABELS as Record<string, string>;
  protected readonly toSend = computed(() => (this.plan() ?? []).filter((p) => p.status === 'DA_INVIARE').length);
  // Testo prodotto dal server con i valori già "escaped", mostrato in un riquadro isolato (sandbox).
  protected readonly safeHtml = computed(() => this.sanitizer.bypassSecurityTrustHtml(this.selected()?.html ?? ''));

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      this.automation();
      this.contract = null;
      this.plan.set(null);
      this.selected.set(null);
    });
  }

  protected search(e: AutoCompleteCompleteEvent) {
    this.contractsApi.list({ q: e.query, pageSize: 10 }).subscribe((p) => this.suggestions.set(p.items));
  }

  protected load() {
    const a = this.automation();
    if (!a || !this.contract?.id) return;
    this.api.preview(a.id, this.contract.id).subscribe({
      next: (list) => {
        this.plan.set(list);
        this.selected.set(list.find((p) => p.status === 'DA_INVIARE') ?? list[0] ?? null);
      },
      error: (e) => this.messages.add({ severity: 'warn', summary: 'Anteprima non disponibile', detail: apiErrorMessage(e) }),
    });
  }

  protected positionsOf(p: PlannedPec) {
    return p.positions.map((x) => `${x.code} (${x.positionNumber})`).join(', ');
  }

  protected attachmentsOf(p: PlannedPec) {
    return p.attachments.map((x) => x.filename).join(', ');
  }

  protected run() {
    const a = this.automation();
    const c = this.contract;
    if (!a || !c) return;
    this.confirm.confirm({
      header: 'Inviare le PEC?',
      message: `Partono ${this.toSend()} PEC per il contratto ${c.number}. I destinatari non inviabili vengono registrati come saltati.`,
      acceptLabel: 'Invia',
      rejectLabel: 'Annulla',
      accept: () => {
        this.running.set(true);
        this.api.run(a.id, c.id).subscribe({
          next: (list) => {
            this.running.set(false);
            const sent = list.filter((p) => p.status === 'DA_INVIARE').length;
            this.messages.add({ severity: 'success', summary: `${sent} PEC in coda`, detail: `Contratto ${c.number}` });
            this.executed.emit();
            this.visible.set(false);
          },
          error: (e) => {
            this.running.set(false);
            this.messages.add({ severity: 'warn', summary: 'Esecuzione non riuscita', detail: apiErrorMessage(e), life: 8000 });
          },
        });
      },
    });
  }
}
