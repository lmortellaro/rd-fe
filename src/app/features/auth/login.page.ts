import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { AuthService } from '../../core/auth/auth.service';
import { BRAND } from '../../core/theme/brand';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, Button, InputText, Password, Message],
  template: `
    <div class="wrap">
      <form class="card" [formGroup]="form" (ngSubmit)="submit()">
        <img class="logo" [src]="brand.logo.full" [alt]="brand.name" />
        <p class="tagline">{{ brand.tagline }}</p>
        @if (error()) {
          <p-message severity="error" class="w-full">{{ error() }}</p-message>
        }

        @if (mfaStep()) {
          <p class="muted">
            @if (useRecovery()) {
              Inserisci uno dei codici di recupero che hai salvato quando hai attivato l'accesso a due fattori.
            } @else {
              Apri l'app di autenticazione sul telefono e inserisci il codice a 6 cifre.
            }
          </p>
          @if (useRecovery()) {
            <label for="recovery">Codice di recupero</label>
            <input pInputText id="recovery" [formControl]="recovery" autocomplete="off" autofocus class="mono" />
          } @else {
            <label for="otp">Codice</label>
            <input
              pInputText
              id="otp"
              [formControl]="otp"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              autofocus
              class="otp"
            />
          }
          <p-button type="button" label="Verifica" [loading]="loading()" [disabled]="useRecovery() ? recovery.invalid : otp.invalid" [fluid]="true" class="mt-2" (onClick)="verify()" />
          <div class="links">
            <p-button type="button" [label]="useRecovery() ? 'Usa il codice dell’app' : 'Usa un codice di recupero'" [link]="true" size="small" (onClick)="toggleRecovery()" />
            <p-button type="button" label="Torna indietro" [link]="true" size="small" severity="secondary" (onClick)="back()" />
          </div>
        } @else {
        <p class="muted">Accedi con le tue credenziali</p>

        <label for="username">Username</label>
        <input pInputText id="username" formControlName="username" autocomplete="username" autofocus />

        <label for="password">Password</label>
        <p-password
          inputId="password"
          formControlName="password"
          [feedback]="false"
          [toggleMask]="true"
          autocomplete="current-password"
      [fluid]="true"
        />

        <p-button type="submit" label="Accedi" [loading]="loading()" [disabled]="form.invalid" [fluid]="true" class="mt-2" />
        }
      </form>
    </div>
  `,
  styles: `
    .wrap { min-height: 100vh; display: grid; place-items: center; background: radial-gradient(circle at 20% 10%, var(--rd-sapphire), var(--rd-night) 70%); padding: 1rem; }
    .card { width: min(400px, 100%); background: var(--p-surface-0); border-radius: 16px; padding: 2rem; display: flex; flex-direction: column; gap: 0.6rem; box-shadow: 0 20px 50px rgb(0 0 0 / 0.3); border-top: 4px solid var(--rd-gold); }
    .logo { width: 210px; align-self: center; margin-bottom: 0.25rem; }
    .tagline { text-align: center; font-size: 0.75rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--rd-gold); font-weight: 600; margin-bottom: 1rem; }
    label { font-size: 0.85rem; font-weight: 500; margin-top: 0.4rem; }
    p { margin: 0 0 0.5rem; }
    .otp { font-size: 1.5rem; letter-spacing: 0.4em; text-align: center; font-variant-numeric: tabular-nums; }
    .links { display: flex; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; }
  `,
})
export class LoginPage {
  protected readonly brand = BRAND;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  /** Secondo passo (codice dell'app o di recupero) dopo una password corretta. */
  protected readonly mfaStep = signal(false);
  protected readonly useRecovery = signal(false);
  protected readonly otp = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{6}$/)] });
  protected readonly recovery = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(6)] });

  async submit() {
    if (this.mfaStep()) return this.verify();
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    const { username, password } = this.form.getRawValue();
    try {
      const res = await this.auth.signIn(username, password);
      if ('mfaPending' in res && res.mfaPending) {
        this.mfaStep.set(true);
        return;
      }
      await this.enter();
    } catch (e) {
      this.error.set(
        e instanceof HttpErrorResponse && e.status === 429
          ? 'Troppi tentativi: riprova tra un minuto'
          : 'Username o password non validi',
      );
      this.form.controls.password.reset();
    } finally {
      this.loading.set(false);
    }
  }

  async verify() {
    const recovery = this.useRecovery();
    if (recovery ? this.recovery.invalid : this.otp.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.auth.verifyMfa(recovery ? { recoveryCode: this.recovery.value.trim() } : { code: this.otp.value.trim() });
      await this.enter();
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : 0;
      this.error.set(
        status === 429
          ? 'Troppi tentativi: riprova tra un minuto'
          : recovery
            ? 'Codice di recupero non valido'
            : 'Codice non valido o scaduto. Dopo 5 tentativi errati l’accesso resta bloccato per 15 minuti; se il problema continua torna indietro e accedi di nuovo.',
      );
      this.otp.reset();
    } finally {
      this.loading.set(false);
    }
  }

  protected toggleRecovery() {
    this.useRecovery.update((v) => !v);
    this.error.set(null);
  }

  protected back() {
    this.mfaStep.set(false);
    this.useRecovery.set(false);
    this.error.set(null);
    this.form.controls.password.reset();
  }

  private async enter() {
    const user = this.auth.user();
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/';
    await this.router.navigateByUrl(user?.mfaSetupRequired ? '/sicurezza' : returnUrl.startsWith('/') ? returnUrl : '/');
  }
}
