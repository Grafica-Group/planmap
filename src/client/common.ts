import type { Strings } from '../shared/i18n.ts';

export function $<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el as unknown as T;
}

export function readPageData<T>(): T {
  return JSON.parse($<HTMLScriptElement>('page-data').textContent ?? '{}') as T;
}

/** The phone menu: full height under the header, the page behind it inert and still, Escape closes it. */
export function initMenu(): void {
  const button = document.getElementById('menu-btn');
  const menu = document.getElementById('menu');
  if (!button || !menu) return;
  const behind = [...document.querySelectorAll<HTMLElement>('main, footer, .sticky-cta')];
  const set = (open: boolean): void => {
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', (open ? button.dataset.close : button.dataset.open) ?? '');
    document.body.classList.toggle('menu-open', open);
    for (const el of behind) el.inert = open;
  };
  button.addEventListener('click', () => set(menu.hidden !== false));
  menu.addEventListener('click', (event) => {
    if ((event.target as Element).closest('a')) set(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      set(false);
      button.focus();
    }
  });
  // A phone turned sideways, or a window made wide, leaves the phone layout: the menu must not stay open behind it.
  window.matchMedia('(min-width: 992px)').addEventListener('change', (event) => {
    if (event.matches) set(false);
  });
}

function setError(input: HTMLElement, message: string): void {
  const err = document.getElementById(`${input.id}-err`);
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  if (err) {
    err.textContent = message;
    err.hidden = message === '';
  }
}

/** The enquiry form: checked here for a quick answer, checked again by the Worker, which is the one that counts. */
export function initEnquiryForm(s: Strings): void {
  const form = document.getElementById('enquiry') as HTMLFormElement | null;
  if (!form) return;
  const status = $<HTMLParagraphElement>('enquiry-status');
  const name = $<HTMLInputElement>('e-name');
  const contact = $<HTMLInputElement>('e-contact');
  const message = $<HTMLTextAreaElement>('e-message');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    setError(name, name.value.trim() === '' ? s.errRequired : '');
    setError(contact, contact.value.trim().length < 3 ? s.errRequired : '');
    setError(message, message.value.length > 1000 ? s.errTooLong : '');
    const firstBad = form.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (firstBad) {
      status.textContent = s.errForm;
      firstBad.focus();
      return;
    }
    const body = Object.fromEntries(new FormData(form).entries());
    if (submit) submit.disabled = true;
    status.textContent = '';
    fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((response) => {
        if (response.status === 201) {
          form.reset();
          status.textContent = s.sent;
        } else status.textContent = response.status === 429 ? s.errRate : response.status === 422 ? s.errForm : s.errSend;
      })
      .catch(() => {
        status.textContent = s.errSend;
      })
      .finally(() => {
        if (submit) submit.disabled = false;
      });
  });
}
