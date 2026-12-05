import { isRowValid, newServiceRow, toServicePayload } from './services-editor';

describe('righe servizio', () => {
  it('richiede descrizione o servizio da catalogo, prezzo e mensilità', () => {
    expect(isRowValid(newServiceRow({ description: 'Consulenza', price: 1200, installments: 12 }))).toBe(true);
    expect(isRowValid(newServiceRow({ serviceId: 'x', price: 500 }))).toBe(true);
    expect(isRowValid(newServiceRow({ price: 500 }))).toBe(false);
    expect(isRowValid(newServiceRow({ description: 'X', price: 0 }))).toBe(false);
    expect(isRowValid(newServiceRow({ description: 'X', price: 10, installments: 0 }))).toBe(false);
  });

  it('converte nel payload del BE: importo a 2 decimali, mese di partenza da 0', () => {
    const p = toServicePayload(newServiceRow({ description: ' Pratica ', price: 199.999, installments: 6, startMonth: 3 }));
    expect(p).toMatchObject({ description: 'Pratica', price: '200.00', installments: 6, startOffset: 2, serviceId: null });
  });
});
