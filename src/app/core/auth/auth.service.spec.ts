import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  it('espone i permessi dell’utente dopo il login', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);

    const login = auth.signIn('mario', 'segreta');
    http.expectOne('/api/v1/auth/sign-in').flush({
      id: '1', username: 'mario', firstName: 'Mario', lastName: 'Rossi', email: null,
      department: 'CONSULENZA', role: { id: 'r', code: 'CONSULENTE', name: 'Consulente' },
      permissions: ['clients.read'],
    });
    await login;

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.can('clients.read')).toBe(true);
    expect(auth.can('users.manage')).toBe(false);
    expect(auth.fullName()).toBe('Mario Rossi');
  });
});

describe('AuthService con due fattori', () => {
  it('la password da sola non autentica: serve il codice', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);

    const first = auth.signIn('mario', 'segreta');
    http.expectOne('/api/v1/auth/sign-in').flush({ mfaPending: true });
    expect(await first).toEqual({ mfaPending: true });
    expect(auth.isAuthenticated()).toBe(false);

    const second = auth.verifyMfa({ code: '123456' });
    const req = http.expectOne('/api/v1/auth/mfa/verify');
    expect(req.request.body).toEqual({ code: '123456' });
    req.flush({
      id: '1', username: 'mario', firstName: 'Mario', lastName: 'Rossi', email: null,
      department: 'CONSULENZA', role: { id: 'r', code: 'CONSULENTE', name: 'Consulente' },
      permissions: [], mfaEnabled: true, mfaSetupRequired: false,
    });
    await second;
    expect(auth.isAuthenticated()).toBe(true);
  });
});
