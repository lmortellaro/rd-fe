import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, type ElementRef, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Editor } from 'primeng/editor';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { openBlob, TemplatesApi } from '../../core/api/documents.api';
import { TEMPLATE_KIND_LABELS, toOptions } from '../../core/api/labels';
import type { DocumentTemplateKind, Placeholder, TemplateDetail, TemplateItem } from '../../core/api/models';
import { apiErrorMessage } from '../../core/http/api.interceptor';
import { PageHeader } from '../../shared/page-header';

type Mode = 'visual' | 'source';

interface Draft {
  id: string | null;
  kind: DocumentTemplateKind;
  code: string;
  name: string;
  subject: string;
}

/** Quill (dentro p-editor): solo i metodi usati qui. */
interface QuillLike {
  root: HTMLElement;
  getSelection(focus?: boolean): { index: number; length: number } | null;
  getLength(): number;
  insertText(index: number, text: string, source?: string): void;
  setSelection(index: number, length?: number): void;
  setContents(delta: unknown, source?: string): void;
  clipboard: { convert(input: { html: string }): unknown };
}

const EMPTY_HTML = '<p><br></p>';

/**
 * Modelli documento (Handlebars): editor visuale o sorgente HTML, segnaposto da inserire nel testo,
 * anteprima con dati di esempio. Ogni salvataggio del testo crea una nuova versione: i documenti già
 * generati restano legati alla versione usata.
 */
@Component({
  selector: 'app-templates',
  imports: [
    DatePipe, FormsModule, Button, Editor, InputText, Message, Select, SelectButton, TableModule, Tag, Textarea, ToggleSwitch,
    PageHeader,
  ],
  template: `
    <app-page-header title="Modelli documento" subtitle="Testi di contratti e integrazioni con i segnaposto dei dati">
      <p-button label="Nuovo modello" icon="pi pi-plus" (onClick)="newTemplate()" />
    </app-page-header>

    <div class="layout">
      <div class="panel list">
        <p-table [value]="templates()" [rowHover]="true" size="small" selectionMode="single" [selection]="selectedItem()" dataKey="code">
          <ng-template #header>
            <tr><th>Modello</th><th>Tipo</th><th>Ver.</th></tr>
          </ng-template>
          <ng-template #body let-t>
            <tr class="clickable" [pSelectableRow]="t" (click)="open(t.id)">
              <td>
                <span class="font-medium">{{ t.name }}</span><br />
                <small class="muted mono">{{ t.code }}</small>
                @if (!t.active) {
                  <p-tag class="ml-2" value="Disattivato" severity="secondary" />
                }
              </td>
              <td>{{ kinds[t.kind] }}</td>
              <td>v{{ t.version }}</td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="3" class="muted">Nessun modello</td></tr></ng-template>
        </p-table>
        <label class="flex items-center gap-2 mt-3 muted">
          <p-toggleswitch [(ngModel)]="includeInactive" (ngModelChange)="reload()" /> Mostra disattivati
        </label>
      </div>

      @if (draft(); as d) {
        <div class="panel editor-panel">
          <div class="form-grid">
            <div class="field span-3">
              <label for="tpl-kind">Tipo</label>
              <p-select inputId="tpl-kind" [options]="kindOptions" optionLabel="label" optionValue="value" [(ngModel)]="d.kind" [disabled]="!!d.id" [fluid]="true" />
            </div>
            <div class="field span-3">
              <label for="tpl-code">Codice</label>
              <input pInputText id="tpl-code" [(ngModel)]="d.code" [disabled]="!!d.id" placeholder="ES. CONTRATTO_STANDARD" />
            </div>
            <div class="field span-6">
              <label for="tpl-name">Nome</label>
              <input pInputText id="tpl-name" [(ngModel)]="d.name" />
            </div>
            @if (d.kind === 'EMAIL' || d.kind === 'PEC') {
              <div class="field">
                <label for="tpl-subject">Oggetto</label>
                <input pInputText id="tpl-subject" [(ngModel)]="d.subject" />
              </div>
            }
          </div>

          <div class="toolbar">
            <p-selectbutton [options]="modeOptions" optionLabel="label" optionValue="value" [ngModel]="mode()" (ngModelChange)="switchMode($event)" [allowEmpty]="false" />
            @if (detail(); as t) {
              <span class="muted">
                Versione {{ t.version }} del {{ t.createdAt | date: 'dd/MM/yyyy HH:mm' }}
                @if (viewingOld()) { · <strong>stai guardando una versione precedente</strong>: salvandola diventa la nuova versione }
              </span>
              <span class="grow"></span>
              <label class="flex items-center gap-2">
                <p-toggleswitch [ngModel]="t.active" (ngModelChange)="setActive($event)" /> Attivo
              </label>
            }
          </div>

          <div class="work">
            <div class="doc">
              @if (mode() === 'visual') {
                <p-editor [style]="{ height: '520px' }" (onInit)="editorReady($event.editor)" />
              } @else {
                <textarea #source pTextarea class="source mono" [(ngModel)]="html" spellcheck="false"></textarea>
              }
            </div>
            <aside class="placeholders">
              <h4>Segnaposto</h4>
              <p class="muted small">Clic per inserire nel punto del cursore.</p>
              @for (g of placeholderGroups(); track g.group) {
                <div class="group">
                  <div class="group-title">{{ g.group }}</div>
                  @for (p of g.items; track p.token) {
                    <button type="button" class="ph" (click)="insert(p.token)" [title]="p.token">
                      <span>{{ p.label }}</span>
                      <code>{{ p.token }}</code>
                    </button>
                  }
                </div>
              }
            </aside>
          </div>

          @if (error()) {
            <p-message severity="error" class="mt-3"><span style="white-space: pre-wrap">{{ error() }}</span></p-message>
          }

          <div class="actions">
            @if (detail(); as t) {
              @if (t.versions.length > 1) {
                <p-select
                  [options]="t.versions"
                  optionValue="id"
                  [ngModel]="viewingId()"
                  (ngModelChange)="loadVersion($event)"
                  placeholder="Versioni"
                  appendTo="body"
                >
                  <ng-template #selectedItem let-v>v{{ v.version }} · {{ v.createdAt | date: 'dd/MM/yyyy' }}</ng-template>
                  <ng-template #item let-v>v{{ v.version }} · {{ v.createdAt | date: 'dd/MM/yyyy HH:mm' }}</ng-template>
                </p-select>
              }
            }
            <span class="grow"></span>
            <p-button label="Anteprima" icon="pi pi-eye" severity="secondary" [outlined]="true" (onClick)="previewHtml()" [loading]="busy() === 'html'" />
            <p-button label="PDF di prova" icon="pi pi-file-pdf" severity="secondary" [outlined]="true" (onClick)="previewPdf()" [loading]="busy() === 'pdf'" />
            <p-button [label]="d.id ? 'Salva nuova versione' : 'Crea modello'" icon="pi pi-save" (onClick)="save()" [loading]="busy() === 'save'" />
          </div>

          @if (preview(); as p) {
            <div class="preview">
              <div class="flex justify-between items-center">
                <h4>Anteprima con dati di esempio</h4>
                <p-button icon="pi pi-times" [text]="true" severity="secondary" (onClick)="preview.set(null)" ariaLabel="Chiudi anteprima" />
              </div>
              <!-- sandbox vuoto: niente script, niente form, origine opaca -->
              <iframe sandbox="" [srcdoc]="p" title="Anteprima del modello"></iframe>
            </div>
          }
        </div>
      } @else {
        <div class="panel empty muted">
          <i class="pi pi-file-edit"></i>
          <p>Scegli un modello dall'elenco o creane uno nuovo.</p>
        </div>
      }
    </div>
  `,
  styles: `
    .layout { display: grid; grid-template-columns: minmax(16rem, 22rem) 1fr; gap: 1rem; align-items: start; }
    .toolbar, .actions { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; margin: 1rem 0 0.75rem; }
    .grow { flex: 1; }
    .work { display: grid; grid-template-columns: 1fr 17rem; gap: 1rem; }
    .doc { min-width: 0; }
    .source { width: 100%; height: 562px; font-size: 0.8rem; resize: vertical; }
    .placeholders { border: 1px solid var(--p-surface-200); border-radius: 10px; padding: 0.75rem; max-height: 562px; overflow: auto; }
    .placeholders h4 { margin: 0; }
    .small { font-size: 0.8rem; margin: 0.25rem 0 0.5rem; }
    .group { margin-bottom: 0.75rem; }
    .group-title { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--p-text-muted-color); margin: 0.5rem 0 0.25rem; }
    .ph { display: flex; flex-direction: column; align-items: flex-start; width: 100%; border: 0; background: none; padding: 0.35rem 0.5rem;
      border-radius: 6px; cursor: pointer; text-align: left; font: inherit; color: inherit; }
    .ph:hover { background: var(--p-surface-100); }
    .ph code { font-size: 0.72rem; color: var(--p-primary-color); word-break: break-all; }
    .preview iframe { width: 100%; height: 640px; border: 1px solid var(--p-surface-200); border-radius: 8px; background: white; }
    .empty { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 20rem; }
    .empty i { font-size: 2.5rem; }
    @media (max-width: 1200px) { .layout, .work { grid-template-columns: 1fr; } }
  `,
})
export class TemplatesPage {
  private readonly api = inject(TemplatesApi);
  private readonly messages = inject(MessageService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly sourceRef = viewChild<ElementRef<HTMLTextAreaElement>>('source');

  protected readonly kinds = TEMPLATE_KIND_LABELS as Record<string, string>;
  protected readonly kindOptions = toOptions(TEMPLATE_KIND_LABELS);
  protected readonly modeOptions = [
    { label: 'Visuale', value: 'visual' },
    { label: 'HTML', value: 'source' },
  ];

  protected readonly templates = signal<TemplateItem[]>([]);
  protected readonly placeholders = signal<Placeholder[]>([]);
  protected readonly detail = signal<TemplateDetail | null>(null);
  /** Versione mostrata nell'editor (può essere precedente a quella corrente). */
  protected readonly viewingId = signal<string | null>(null);
  protected readonly viewingOld = computed(() => !!this.detail() && this.viewingId() !== this.detail()!.id);
  protected readonly selectedItem = computed(() => this.templates().find((t) => t.code === this.detail()?.code) ?? null);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly mode = signal<Mode>('visual');
  /**
   * HTML dell'anteprima, già reso ed escapato dal BE. Va marcato come fidato perché la sanitizzazione di
   * Angular su srcdoc toglierebbe <style>; l'iframe ha sandbox vuoto (niente script né form).
   */
  protected readonly preview = signal<SafeHtml | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<'save' | 'html' | 'pdf' | null>(null);
  protected includeInactive = false;
  /** HTML del modello: fonte di verità in modalità sorgente, copia in modalità visuale. */
  protected html = '';
  private quill: QuillLike | null = null;

  protected readonly placeholderGroups = computed(() => {
    const groups = new Map<string, Placeholder[]>();
    for (const p of this.placeholders()) groups.set(p.group, [...(groups.get(p.group) ?? []), p]);
    return [...groups].map(([group, items]) => ({ group, items }));
  });

  constructor() {
    this.reload();
    this.api.placeholders().subscribe((p) => this.placeholders.set(p));
  }

  protected reload() {
    this.api.list({ includeInactive: this.includeInactive }).subscribe((t) => this.templates.set(t));
  }

  protected newTemplate() {
    this.detail.set(null);
    this.viewingId.set(null);
    this.setEditing({ id: null, kind: 'CONTRATTO', code: '', name: '', subject: '' }, EMPTY_HTML);
  }

  protected open(id: string) {
    this.api.get(id).subscribe((t) => {
      this.detail.set(t);
      this.viewingId.set(t.id);
      this.setEditing({ id: t.id, kind: t.kind, code: t.code, name: t.name, subject: t.subject ?? '' }, t.html);
    });
  }

  protected loadVersion(id: string) {
    this.api.get(id).subscribe((v) => {
      this.viewingId.set(id);
      this.setHtml(v.html);
    });
  }

  private setEditing(draft: Draft, html: string) {
    this.error.set(null);
    this.preview.set(null);
    const sameEditor = !!this.draft() && this.mode() === 'visual' && !!this.quill;
    this.draft.set(draft);
    if (sameEditor) this.setHtml(html);
    else this.html = html;
  }

  private setHtml(html: string) {
    this.html = html;
    if (this.mode() === 'visual' && this.quill) this.quill.setContents(this.quill.clipboard.convert({ html }), 'silent');
  }

  protected editorReady(quill: QuillLike) {
    this.quill = quill;
    quill.setContents(quill.clipboard.convert({ html: this.html }), 'silent');
  }

  /**
   * HTML corrente. In modalità visuale si legge il DOM dell'editor e non il valore del modello di
   * p-editor: Quill 2 lo produce con getSemanticHTML(), che trasforma ogni spazio in &nbsp; e
   * romperebbe i blocchi Handlebars ({{#each rate}}).
   */
  private currentHtml(): string {
    if (this.mode() === 'visual' && this.quill) this.html = this.quill.root.innerHTML;
    return this.html;
  }

  protected switchMode(mode: Mode) {
    if (mode === this.mode()) return;
    this.currentHtml();
    if (mode === 'visual') this.quill = null; // il nuovo p-editor si inizializza con this.html
    this.mode.set(mode);
  }

  protected insert(token: string) {
    if (this.mode() === 'visual' && this.quill) {
      const range = this.quill.getSelection(true) ?? { index: this.quill.getLength() - 1, length: 0 };
      this.quill.insertText(range.index, token, 'user');
      this.quill.setSelection(range.index + token.length, 0);
      return;
    }
    const el = this.sourceRef()?.nativeElement;
    if (!el) return;
    const start = el.selectionStart ?? this.html.length;
    const end = el.selectionEnd ?? start;
    this.html = this.html.slice(0, start) + token + this.html.slice(end);
    el.value = this.html;
    el.focus();
    el.setSelectionRange(start + token.length, start + token.length);
  }

  protected save() {
    const d = this.draft();
    if (!d) return;
    const html = this.currentHtml();
    this.error.set(null);
    this.busy.set('save');
    const body = { name: d.name.trim(), subject: d.subject.trim() || null, html };
    const req = d.id
      ? this.api.update(this.detail()!.id, body)
      : this.api.create({ ...body, kind: d.kind, code: d.code.trim() });
    req.subscribe({
      next: (t) => {
        this.busy.set(null);
        const changed = !d.id || t.id !== this.detail()?.id;
        this.messages.add({
          severity: 'success',
          summary: d.id ? (changed ? `Salvata la versione ${t.version}` : 'Nessuna modifica al testo') : 'Modello creato',
        });
        this.detail.set(t);
        this.viewingId.set(t.id);
        this.draft.set({ ...d, id: t.id });
        this.reload();
      },
      error: (e) => {
        this.busy.set(null);
        this.error.set(apiErrorMessage(e));
      },
    });
  }

  protected setActive(active: boolean) {
    const t = this.detail();
    if (!t) return;
    this.api.update(t.id, { active }).subscribe({
      next: (updated) => {
        this.detail.set(updated);
        this.messages.add({ severity: 'success', summary: active ? 'Modello attivato' : 'Modello disattivato' });
        this.reload();
      },
      error: (e) => {
        this.detail.set({ ...t });
        this.messages.add({ severity: 'warn', summary: 'Operazione non riuscita', detail: apiErrorMessage(e) });
      },
    });
  }

  protected previewHtml() {
    this.error.set(null);
    this.busy.set('html');
    this.api.previewHtml({ html: this.currentHtml() }).subscribe({
      next: ({ html }) => {
        this.busy.set(null);
        this.preview.set(this.sanitizer.bypassSecurityTrustHtml(html));
      },
      error: (e) => this.previewFailed(e),
    });
  }

  protected previewPdf() {
    this.error.set(null);
    this.busy.set('pdf');
    this.api.previewPdf({ html: this.currentHtml() }).subscribe({
      next: (pdf) => {
        this.busy.set(null);
        openBlob(pdf);
      },
      error: (e) => this.previewFailed(e),
    });
  }

  private async previewFailed(e: unknown) {
    this.busy.set(null);
    // Con responseType blob/text il corpo dell'errore non è JSON già decodificato.
    let message = apiErrorMessage(e, 'Anteprima non riuscita');
    const body = (e as { error?: unknown }).error;
    try {
      const text = body instanceof Blob ? await body.text() : typeof body === 'string' ? body : null;
      if (text) {
        const parsed = JSON.parse(text) as { message?: string | string[] };
        message = Array.isArray(parsed.message) ? parsed.message.join('\n') : (parsed.message ?? message);
      }
    } catch {
      /* corpo non JSON: resta il messaggio generico */
    }
    this.error.set(message);
  }
}
