import { useState, useRef, useEffect } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';

export function useConfirmAction() {
  const [message, setMessage] = useState('');
  const pending = useRef<((answer: boolean) => void) | null>(null);
  const finish = (answer: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    setMessage('');
    resolve?.(answer);
  };
  useEffect(() => () => { pending.current?.(false); pending.current = null; }, []);
  const confirmAction = (text: string): Promise<boolean> => {
    if (pending.current) return Promise.resolve(false);
    return new Promise(resolve => { pending.current = resolve; setMessage(text); });
  };
  const confirmation = (
    <AlertDialog open={Boolean(message)} onOpenChange={open => { if (!open) finish(false); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Megerősítés</AlertDialogTitle>
          <AlertDialogDescription>{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => finish(false)}>Mégse</AlertDialogCancel>
          <AlertDialogAction onClick={() => finish(true)}>Megerősítés</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  return { confirmAction, confirmation };
}
