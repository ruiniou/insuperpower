import { toast } from '../../store/store';

export async function saveZip(build: () => Promise<Blob>, name: string) {
  try {
    const url = URL.createObjectURL(await build());
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    toast('Could not prepare this ZIP. Try downloading it again.', { type: 'error' });
  }
}
