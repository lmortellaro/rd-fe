import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { concatMap } from 'rxjs';
import { CatalogApi, ContractsApi } from '../../core/api/contracts.api';
import { PLAN_MODE_LABELS } from '../../core/api/labels';
import type { AmendmentItem, CatalogItem, ContractDetail, PlanMode } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { fromIsoDate, toIsoDate } from '../../shared/dates';
import { isRowValid, newServiceRow, ServicesEditor, toServicePayload, type ServiceRow } from './services-editor';

/**
 * Integrazione contrattuale: motivo, servizi aggiunti (facoltativi) e parametri del nuovo piano.
 * Le posizioni dell'integrazione si aggiungono dal dettaglio del contratto.
 */
@Component({
  selector: 'app-amendment-dialog',
  imports: [FormsModule, Button, DatePicker, Dialog, InputNumber, Message, Select, Textarea, ServicesEditor],
  template: `
    <p-dialog [header]="amendment() ? 'Integrazione n. ' + amendment()!.seq : 'Nuova integrazione'" [(visible)]="visible" [modal]="true" [style]="{ width: '64rem' }" [draggable]="false">
      <div class="form-grid">
        <div class="field">
          <label for="am-reason">Motivo</label>
          <textarea pTextarea id="am-reason" rows="2" [(ngModel)]="reason" placeholder="Es. nuova posizione da gestire, servizio aggiuntivo"></textarea>
        </div>
        <div class="field span-4">
          <label for="am-mode">Modalità del nuovo piano</label>
          <p-select inputId="am-mode" [options]="modeOptions" optionLabel="label" optionValue="value" [(ngModel)]="planMode" appendTo="body" />
        </div>
        @if (planMode === 'COSTANTE') {
          <div class="field span-4">
            <label for="am-dur">Numero di rate</label>
            <p-inputnumber inputId="am-dur" [(ngModel)]="duration" [min]="1" [max]="600" placeholder="Automatico" />
          </div>
        }
        <div class="field span-4">
          <label for="am-first">Prima scadenza del nuovo piano</label>
          <p-datepicker inputId="am-first" [(ngModel)]="firstDueDate" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" appendTo="body" placeholder="Prima rata non pagata" />
        </div>
      </div>
      <h4>Servizi aggiunti</h4>
      <p class="muted">Facoltativi: un'integrazione può aggiungere solo posizioni. Alla firma il residuo del piano in corso e i nuovi servizi formano un nuovo piano.</p>
      <app-services-editor [catalog]="catalog()" [(rows)]="services" [minRows]="0" />
      @if (error()) {
        <p-message severity="error" class="mt-3">{{ error() }}</p-message>
      }
      <ng-template #footer>
        <p-button label="Annulla" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Salva" icon="pi pi-check" (onClick)="save()" [loading]="saving()" [disabled]="!valid()" />
      </ng-template>
    </p-dialog>
  `,
})
export class AmendmentDialog {
  private readonly api = inject(ContractsApi);
  private readonly catalogApi = inject(CatalogApi);

  readonly visible = model(false);
  readonly contractId = input.required<string>();
  readonly amendment = input<AmendmentItem | null>(null);
  readonly saved = output<ContractDetail>();

  /** Senza scelta (null) vale la modalità del contratto. */
  protected readonly modeOptions: { label: string; value: PlanMode | null }[] = [
    { label: 'Come il contratto', value: null },
    { label: PLAN_MODE_LABELS.PER_SERVIZIO, value: 'PER_SERVIZIO' },
    { label: PLAN_MODE_LABELS.COSTANTE, value: 'COSTANTE' },
  ];
  protected readonly catalog = signal<CatalogItem[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected reason = '';
  protected planMode: PlanMode | null = null;
  protected duration: number | null = null;
  protected firstDueDate: Date | null = null;
  protected readonly services = signal<ServiceRow[]>([]);

  constructor() {
    this.catalogApi.list().subscribe((c) => this.catalog.set(c));
    effect(() => {
      if (!this.visible()) return;
      const a = this.amendment();
      this.error.set(null);
      this.reason = a?.reason ?? '';
      this.planMode = a?.planMode ?? null;
      this.duration = a?.planDurationMonths ?? null;
      this.firstDueDate = fromIsoDate(a?.firstDueDate);
      this.services.set(
        (a?.services ?? []).map((s) =>
          newServiceRow({ serviceId: s.serviceId, description: s.description, price: Number(s.price), installments: s.installments, startMonth: s.startOffset + 1 }),
        ),
      );
    });
  }

  protected valid() {
    return this.reason.trim().length > 0 && this.services().every(isRowValid);
  }

  protected save() {
    const services = this.services().map(toServicePayload).map(({ key: _k, ...s }) => s);
    const params = {
      reason: this.reason.trim(),
      planMode: this.planMode,
      planDurationMonths: this.planMode === 'COSTANTE' ? this.duration : null,
      firstDueDate: toIsoDate(this.firstDueDate),
    };
    const a = this.amendment();
    const req = a
      ? this.api.updateAmendment(a.id, params).pipe(concatMap(() => this.api.replaceAmendmentServices(a.id, services)))
      : this.api.createAmendment(this.contractId(), { ...params, services });
    this.saving.set(true);
    req.subscribe({
      next: (c) => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(c);
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(e));
      },
    });
  }
}
