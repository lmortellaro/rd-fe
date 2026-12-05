import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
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
        <p class="muted">Accedi con le tue credenziali</p>

        @if (error()) {
          <p-message severity="error" class="w-full">{{ error() }}</p-message>
        }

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

  async submit() {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    const { username, password } = this.form.getRawValue();
    try {
      await this.auth.signIn(username, password);
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/';
      await this.router.navigateByUrl(returnUrl.startsWith('/') ? returnUrl : '/');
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
}
