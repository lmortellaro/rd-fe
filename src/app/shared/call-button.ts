import { Component, computed, inject, input } from '@angular/core';
import { Button } from 'primeng/button';
import { Tooltip } from 'primeng/tooltip';
import { AuthService } from '../core/auth/auth.service';
import { SoftphoneService } from '../core/telephony/softphone.service';

/** "Chiama" accanto a un numero: parte dal telefono del gestionale col numero aziendale (D37). */
@Component({
  selector: 'app-call-button',
  imports: [Button, Tooltip],
  template: `
    @if (visible()) {
      <p-button
        [label]="label() || undefined"
        icon="pi pi-phone"
        [size]="label() ? undefined : 'small'"
        [text]="!label()"
        [outlined]="!!label()"
        severity="secondary"
        [disabled]="busy()"
        [pTooltip]="label() ? undefined : 'Chiama ' + number()"
        tooltipPosition="top"
        [ariaLabel]="'Chiama ' + number()"
        (onClick)="phone.dial(number()!, client())"
      />
    }
  `,
  styles: `:host { display: inline-flex; vertical-align: middle; }`,
})
export class CallButton {
  protected readonly phone = inject(SoftphoneService);
  private readonly auth = inject(AuthService);
  readonly number = input<string | null | undefined>();
  readonly client = input<{ id: string; name: string; code: string } | null>(null);
  /** Testo del pulsante; vuoto = solo icona. */
  readonly label = input('');
  protected readonly visible = computed(() => !!this.number()?.trim() && this.auth.can('telephony.use') && this.phone.ready());
  protected readonly busy = computed(() => !!this.phone.active() || !!this.phone.incoming());
}
