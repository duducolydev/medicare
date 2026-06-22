import Swal from 'sweetalert2';

interface ConfirmOpts {
  title: string;
  text?: string;
  confirmLabel?: string;
  danger?: boolean;
}

export async function confirmAction(opts: ConfirmOpts | string): Promise<boolean> {
  const o: ConfirmOpts = typeof opts === 'string' ? { title: opts } : opts;
  const res = await Swal.fire({
    title: o.title,
    text: o.text,
    icon: o.danger !== false ? 'warning' : 'question',
    showCancelButton: true,
    confirmButtonText: o.confirmLabel ?? 'Confirmer',
    cancelButtonText: 'Annuler',
    confirmButtonColor: o.danger !== false ? '#DC2626' : '#1E40AF',
    cancelButtonColor: '#6B7280',
    reverseButtons: true,
    focusCancel: true,
    customClass: { popup: 'swal-medicare' },
  });
  return res.isConfirmed;
}

export const confirmDelete = (label: string, extra?: string) =>
  confirmAction({ title: label, text: extra, confirmLabel: 'Supprimer', danger: true });
