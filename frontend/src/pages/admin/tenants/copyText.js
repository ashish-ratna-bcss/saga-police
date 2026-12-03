import { toast } from 'sonner';

export const copyText = async (text, what = 'Text') => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error('Copy is blocked by the browser. Select the text and copy it.');
  }
};
