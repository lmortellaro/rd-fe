import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { Subject, debounceTime, switchMap, catchError, of } from 'rxjs';
import type { PlanMode, ReschedulePayload, ReschedulePreviewResponse, RescheduleResult } from '../../core/api/models';
import { PaymentsApi } from '../../core/api/payments.api';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { toIsoDate } from '../../shared/dates';
import { EurPipe } from '../../shared/money';
import { PlanTable, type PlanRow } from '../../shared/plan-table';

/**
 * Ripianificazione: il residuo non pagato diventa un nuovo piano (nuova versione). Anteprima dal
 * BE a ogni modifica; alla conferma si genera il PDF del piano e, se scelto, parte l'email.
 */
@Component({
  selector: 'app-reschedule-dialog',
  imports: [FormsModule, Button, DatePicker, Dialog, InputNumber, Message, SelectButton, TableModule, Textarea, ToggleSwitch, EurPipe, PlanTable],
  template: `
    <p-dialog [header]="'Ripianifica le rate · ' + contractNumber()" [(visible)]="visible" [modal]="true" [style]="{ width: '60rem' }" [draggable]="false">
      <div class="form-grid">
        <div class="field span-5">
          <span class="label">Modalità</span>
          <p-selectbutton [options]="modeOptions" optionLabel="label" optionValue="value" [(ngModel)]="mode" (ngModelChange)="changed()" [allowEmpty]="false" />
        </div>
        <div class="field span-3">
          <label for="rs-months">Numero di rate</label>
          <p-inputnumber inputId="rs-months" [(ngModel)]="months" (ngModelChange)="changed()" [min]="1" [max]="120" [showButtons]="true" [disabled]="mode !== 'COSTANTE'" [fluid]="true" placeholder="Automatico" />
        </div>
        <div class="field span-4">
          <label for="rs-first">Prima rata il</label>
          <p-datepicker inputId="rs-first" [(ngModel)]="firstDue" (ngModelChange)="changed()" dateFormat="dd/mm/yy" [showIcon]="true" [minDate]="today" appendTo="body" [fluid]="true" />
        </div>
      </div>

      @if (data(); as d) {
        <div class="residual">
          <div>
            <span class="muted">Residuo da ripianificare</span>
            <strong>{{ d.residualAmount | eur }}</strong>
            <span class="muted small">{{ d.replacedInstallments }} rate aperte del piano attuale verranno sostituite</span>
          </div>
          <p-table [value]="d.residual" size="small" class="services">
            <ng-template #header>
              <tr><th>Servizio</th><th class="num">Residuo</th><th class="num">Rate aperte</th></tr>
            </ng-template>
            <ng-template #body let-r>
              <tr><td>{{ r.description }}</td><td class="num">{{ r.residualAmount | eur }}</td><td class="num">{{ r.openInstallments }}</td></tr>
            </ng-template>
          </p-table>
        </div>
        <h4>Nuovo piano</h4>
        <app-plan-table [rows]="rows()" scrollHeight="260px" />
      }
      @if (error()) {
        <p-message severity="error" class="mt-2">{{ error() }}</p-message>
      }

      <div class="form-grid mt-3">
        <div class="field span-8">
          <label for="rs-notes">Note (accordo con il cliente)</label>
          <textarea pTextarea id="rs-notes" rows="2" [(ngModel)]="notes" maxlength="1000"></textarea>
        </div>
        <div class="field span-4">
          <span class="label">Invio al cliente</span>
          <label class="toggle"><p-toggleswitch [(ngModel)]="sendEmail" /> Email con il PDF del piano</label>
        </div>
      </div>

      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Conferma nuovo piano" icon="pi pi-check" [disabled]="!data() || loading()" [loading]="busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .residual { display: grid; grid-template-columns: 16rem 1fr; gap: 1.25rem; align-items: start; margin: 0.5rem 0 1rem; }
    .residual > div { display: flex; flex-direction: column; gap: 0.3rem; border: 1px solid var(--p-surface-200); border-radius: 10px; padding: 0.75rem 1rem; }
    .residual strong { font-size: 1.3rem; }
    .num { text-align: right; }
    .small { font-size: 0.85rem; }
    .toggle { display: flex; gap: 0.5rem; align-items: center; min-height: 2.5rem; }
    h4 { margin: 0.5rem 0; }
    .mt-3 { margin-top: 1rem; }
  `,
})
export class RescheduleDialog {
  private readonly api = inject(PaymentsApi);

  readonly visible = model(false);
  readonly contractId = input.required<string>();
  readonly contractNumber = input('');
  readonly saved = output<RescheduleResult>();

  protected readonly modeOptions: { label: string; value: PlanMode }[] = [
    { label: 'Rata costante', value: 'COSTANTE' },
    { label: 'Per servizio', value: 'PER_SERVIZIO' },
  ];
  protected readonly today = new Date();
  protected mode: PlanMode = 'COSTANTE';
  protected months: number | null = 12;
  protected firstDue: Date | null = null;
  protected notes = '';
  protected sendEmail = true;
  protected readonly data = signal<ReschedulePreviewResponse | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  private readonly preview$ = new Subject<ReschedulePayload>();

  protected readonly rows = computed<PlanRow[]>(() => {
    const d = this.data();
    if (!d) return [];
    const labels = new Map(d.residual.map((r) => [r.contractServiceId, r.description]));
    return d.preview.installments.map((i) => ({
      seq: i.seq,
      dueDate: i.dueDate,
      amount: i.amount,
      allocations: i.allocations.map((a) => ({ label: labels.get(a.serviceKey) ?? '', amount: a.amount })),
    }));
  });

  constructor() {
    this.preview$
      .pipe(
        debounceTime(250),
        switchMap((body) =>
          this.api.reschedulePreview(this.contractId(), body).pipe(
            catchError((e) => {
              this.error.set(apiErrorMessage(e));
              return of(null);
            }),
          ),
        ),
      )
      .subscribe((d) => {
        this.loading.set(false);
        this.data.set(d);
      });
    effect(() => {
      if (!this.visible()) return;
      // Default: prima rata tra 15 giorni, 12 rate costanti.
      this.mode = 'COSTANTE';
      this.months = 12;
      this.firstDue = new Date(Date.now() + 15 * 86_400_000);
      this.notes = '';
      this.sendEmail = true;
      this.data.set(null);
      this.changed();
    });
  }

  protected changed() {
    const firstDueDate = toIsoDate(this.firstDue);
    if (!firstDueDate) return;
    this.error.set(null);
    this.loading.set(true);
    this.preview$.next(this.payload(firstDueDate));
  }

  protected save() {
    const firstDueDate = toIsoDate(this.firstDue);
    if (!firstDueDate) return;
    this.busy.set(true);
    this.api.reschedule(this.contractId(), { ...this.payload(firstDueDate), notes: this.notes.trim() || null, sendEmail: this.sendEmail }).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.visible.set(false);
        this.saved.emit(r);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  private payload(firstDueDate: string): ReschedulePayload {
    return { planMode: this.mode, planDurationMonths: this.mode === 'COSTANTE' ? this.months : null, firstDueDate };
  }
}
