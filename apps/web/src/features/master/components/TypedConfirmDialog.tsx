import { useState } from 'react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';

interface TypedConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** Texto que o usuário precisa digitar (slug/e-mail). Vazio = só confirma. */
  expected?: string;
  /** Pede um valor livre (ex.: e-mail do novo dono) em vez de comparar. */
  inputLabel?: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: (value: string) => void | Promise<void>;
}

/** Substitui window.prompt(): confirmação digitada (destrutiva) ou entrada de um valor. */
export function TypedConfirmDialog({
  open, onOpenChange, title, description, expected, inputLabel, confirmLabel, destructive, busy, onConfirm,
}: TypedConfirmDialogProps) {
  const [value, setValue] = useState('');
  const matches = expected ? value.trim().toLowerCase() === expected.trim().toLowerCase() : value.trim().length > 0;
  const label = inputLabel ?? (expected ? `Digite "${expected}" para confirmar` : '');

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) setValue(''); onOpenChange(next); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {label && (
          <div className="space-y-2">
            <Label htmlFor="typed-confirm" className="text-xs">{label}</Label>
            <Input id="typed-confirm" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={(label !== '' && !matches) || busy}
            onClick={() => void onConfirm(value.trim())}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
