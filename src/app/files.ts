import { openFile } from './actions';

/** The one hidden file input: PDFs and review files both come through it. */
export function openPicker() {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.pdf,application/pdf,.json,application/json' });
  input.addEventListener('change', () => { if (input.files?.[0]) void openFile(input.files[0]); });
  input.click();
}
