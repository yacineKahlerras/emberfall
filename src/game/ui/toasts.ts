// Toasts: short notes stacked just above the ability bar, up to three at once, newest at the bottom.
import { hudElements } from './elements';

// toasts: up to three at once, newest at the bottom; more wait their turn
const TOAST_MAX = 3,
  TOAST_LIFE = 3.4;
const shownToasts: { element: HTMLElement; text: string; timeLeft: number }[] = [];
const toastQueue: string[] = [];

function pushToast(text: string) {
  const toastElement = document.createElement('div');
  toastElement.className = 'toast';
  toastElement.textContent = text;
  hudElements.toasts.appendChild(toastElement);
  void toastElement.offsetWidth;
  toastElement.classList.add('show');
  shownToasts.push({ element: toastElement, text, timeLeft: TOAST_LIFE });
}

function dropToast(i: number) {
  const [toast] = shownToasts.splice(i, 1);
  toast.element.classList.remove('show');
  toast.element.classList.add('gone');
  setTimeout(() => toast.element.remove(), 400);
}

export function showToast(text: string) {
  const same = shownToasts.find((toast) => toast.text === text);
  if (same) {
    same.timeLeft = TOAST_LIFE;
    return;
  } // already up: keep it there longer
  if (toastQueue.includes(text)) return;
  if (shownToasts.length < TOAST_MAX) pushToast(text);
  else toastQueue.push(text);
}

/** Take down toasts (shown or waiting) whose text starts with `prefix`, once they no longer apply. */
export function clearToast(prefix: string) {
  for (let i = shownToasts.length - 1; i >= 0; i--) if (shownToasts[i].text.startsWith(prefix)) dropToast(i);
  for (let i = toastQueue.length - 1; i >= 0; i--) if (toastQueue[i].startsWith(prefix)) toastQueue.splice(i, 1);
}

export function updateToasts(dt: number) {
  // toasts: the oldest leaves first; a full lane makes it leave a little sooner
  for (let i = shownToasts.length - 1; i >= 0; i--)
    if ((shownToasts[i].timeLeft -= dt * (toastQueue.length && i === 0 ? 1.6 : 1)) <= 0) dropToast(i);
  while (toastQueue.length && shownToasts.length < TOAST_MAX) pushToast(toastQueue.shift()!);
}
