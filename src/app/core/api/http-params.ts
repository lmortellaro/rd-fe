import { HttpParams } from '@angular/common/http';

/** Converte un oggetto di filtri in HttpParams, saltando valori vuoti. */
export function toParams(query: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params = params.set(key, String(value));
  }
  return params;
}
