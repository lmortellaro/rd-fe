import { fillTemplate } from './whatsapp-template-dialog';

describe('fillTemplate', () => {
  it('mette i valori al posto dei segnaposto, "-" se mancano, senza a capo', () => {
    const t = { body: 'Ciao {{1}}, ci vediamo il {{2}} alle {{ 3 }}.', variables: ['client.firstName', 'appointment.date', 'appointment.time'] };
    expect(fillTemplate(t, { 'client.firstName': 'Lia\n', 'appointment.date': 'lunedì  14 dicembre' })).toBe('Ciao Lia, ci vediamo il lunedì 14 dicembre alle -.');
  });

  it('lascia i segnaposto senza dato', () => {
    expect(fillTemplate({ body: 'A {{1}} {{2}}', variables: ['x'] }, { x: 'b' })).toBe('A b {{2}}');
  });
});
