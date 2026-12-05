import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { toObservable, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';
import { catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { ContractsApi } from '../../core/api/contracts.api';
import { PLAN_MODE_LABELS, toOptions } from '../../core/api/labels';
import type { PlanMode, PlanPreview } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { toIsoDate } from '../../shared/dates';
import { EurPipe, fromCents, toCents } from '../../shared/money';
import { PlanTable, type PlanRow } from '../../shared/plan-table';
import { isRowValid, toServicePayload, type ServiceRow } from './services-editor';

export interface PlanParams {
  planMode: PlanMode;
  firstDueDate: Date | null;
  durationMonths: number | null;
  customAmounts: (number | null)[];
}

/** Parametri del piano rate con anteprima calcolata dal BE in tempo reale. */
@Component({
  selector: 'app-plan-editor',
  imports: [FormsModule, Button, DatePicker, InputNumber, Message, SelectButton, PlanTable, EurPipe],
  template: `
    <div class="form-grid">
      <div class="field span-6">
        <label>Modalità del piano</label>
        <p-selectbutton [options]="modeOptions" optionLabel="label" optionValue="value" [ngModel]="params().planMode" (ngModelChange)="setMode($event)" [allowEmpty]="false" />
      </div>
      <div class="field span-3">
        <label for="firstDue">Prima scadenza</label>
        <p-datepicker inputId="firstDue" [ngModel]="params().firstDueDate" (ngModelChange)="patch({ firstDueDate: $event })" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
      </div>
      @if (params().planMode === 'COSTANTE') {
        <div class="field span-3">
          <label for="duration">Numero di rate</label>
          <p-inputnumber inputId="duration" [ngModel]="params().durationMonths" (ngModelChange)="patch({ durationMonths: $event })" [min]="1" [max]="600" [showButtons]="true" placeholder="Durata del servizio più lungo" />
        </div>
      }
    </div>
    <p class="muted hint">{{ modeHint() }}</p>

    @if (params().planMode === 'PERSONALIZZATO') {
      <div class="custom">
        @for (a of params().customAmounts; track $index; let i = $index) {
          <div class="custom-row">
            <span class="muted">Rata {{ i + 1 }}</span>
            <p-inputnumber [ngModel]="a" (ngModelChange)="setCustom(i, $event)" mode="currency" currency="EUR" locale="it-IT" [min]="0" />
            <p-button icon="pi pi-times" [text]="true" severity="secondary" (onClick)="removeCustom(i)" ariaLabel="Rimuovi rata" />
          </div>
        }
      </div>
      <div class="flex gap-2 items-center mt-2">
        <p-button label="Aggiungi rata" icon="pi pi-plus" [text]="true" (onClick)="addCustom()" />
        <span [class.bad]="customDiff() !== 0">
          Somma rate {{ customSum() | eur }} su {{ servicesTotal() | eur }}
          @if (customDiff() !== 0) { (differenza {{ diffLabel() | eur }}) }
        </span>
      </div>
    }

    @if (error()) {
      <p-message severity="warn" class="mt-3">{{ error() }}</p-message>
    } @else if (preview(); as p) {
      <div class="mt-3"><app-plan-table [rows]="rows()" scrollHeight="360px" /></div>
    } @else {
      <p class="muted mt-3">Completa i servizi e la prima scadenza per vedere il piano.</p>
    }
  `,
  styles: `
    .hint { margin: 0.5rem 0 0; font-size: 0.85rem; }
    .custom { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 0.5rem; margin-top: 0.75rem; }
    .custom-row { display: flex; align-items: center; gap: 0.5rem; }
    .custom-row span { min-width: 3.5rem; font-size: 0.85rem; }
    .bad { color: var(--p-red-600); }
  `,
})
export class PlanEditor {
  private readonly api = inject(ContractsApi);

  readonly services = input.required<ServiceRow[]>();
  readonly params = model.required<PlanParams>();
  readonly previewChange = output<PlanPreview | null>();

  protected readonly modeOptions = toOptions(PLAN_MODE_LABELS);
  protected readonly preview = signal<PlanPreview | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly servicesTotal = computed(() => fromCents(this.services().reduce((s, r) => s + toCents(r.price), 0)));
  protected readonly customSum = computed(() => fromCents(this.params().customAmounts.reduce((s: number, a) => s + toCents(a), 0)));
  protected readonly customDiff = computed(() => toCents(this.customSum()) - toCents(this.servicesTotal()));
  protected readonly diffLabel = computed(() => fromCents(this.customDiff()));

  protected readonly modeHint = computed(() => {
    switch (this.params().planMode) {
      case 'PER_SERVIZIO':
        return 'Ogni servizio è diviso nelle sue mensilità: la rata è la somma dei servizi attivi nel mese (più alta all\'inizio, più bassa alla fine).';
      case 'COSTANTE':
        return 'Il totale è diviso in rate uguali. Senza numero di rate si usa la durata del servizio più lungo.';
      default:
        return 'Importi delle rate liberi: la somma deve coincidere con il totale dei servizi.';
    }
  });

  protected readonly rows = computed<PlanRow[]>(() => {
    const labels = new Map(this.services().map((s) => [s.key, s.description || 'Servizio']));
    return (this.preview()?.installments ?? []).map((i) => ({
      seq: i.seq,
      dueDate: i.dueDate,
      amount: i.amount,
      allocations: i.allocations.map((a) => ({ label: labels.get(a.serviceKey) ?? '', amount: a.amount })),
    }));
  });

  /** Richiesta di anteprima (null se i dati sono incompleti). */
  private readonly request = computed(() => {
    const p = this.params();
    const services = this.services();
    if (!p.firstDueDate || services.length === 0 || !services.every(isRowValid)) return null;
    return {
      planMode: p.planMode,
      firstDueDate: toIsoDate(p.firstDueDate)!,
      planDurationMonths: p.planMode === 'COSTANTE' ? p.durationMonths : null,
      planCustomAmounts:
        p.planMode === 'PERSONALIZZATO' ? p.customAmounts.filter((a): a is number => !!a).map((a) => fromCents(toCents(a))) : null,
      services: services.map(toServicePayload),
    };
  });

  constructor() {
    toObservable(this.request)
      .pipe(
        debounceTime(250),
        switchMap((req) =>
          req
            ? this.api.previewPlan(req).pipe(
                map((p) => ({ p, e: null as string | null })),
                catchError((e) => of({ p: null, e: apiErrorMessage(e) })),
              )
            : of({ p: null, e: null }),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ p, e }) => {
        this.preview.set(p);
        this.error.set(e);
        this.previewChange.emit(p);
      });
  }

  protected patch(change: Partial<PlanParams>) {
    this.params.update((p) => ({ ...p, ...change }));
  }

  /** Passando a "personalizzato" si parte dalle rate correnti, da ritoccare. */
  protected setMode(planMode: PlanMode) {
    const custom =
      planMode === 'PERSONALIZZATO' && this.params().customAmounts.length === 0
        ? (this.preview()?.installments ?? []).map((i) => Number(i.amount))
        : this.params().customAmounts;
    this.patch({ planMode, customAmounts: custom });
  }

  protected setCustom(i: number, v: number | null) {
    this.patch({ customAmounts: this.params().customAmounts.map((a, j) => (j === i ? v : a)) });
  }
  protected addCustom() {
    this.patch({ customAmounts: [...this.params().customAmounts, null] });
  }
  protected removeCustom(i: number) {
    this.patch({ customAmounts: this.params().customAmounts.filter((_, j) => j !== i) });
  }
}
