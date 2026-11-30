import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"
import { useUiSound } from "../../sound/scope"

function Dialog({ onOpenChange, ...props }: DialogPrimitive.Root.Props) {
  const sound = useUiSound()
  return (
    <DialogPrimitive.Root
      onOpenChange={(open, details) => {
        sound(open ? "open" : "close")
        onOpenChange?.(open, details)
      }}
      {...props}
    />
  )
}

function AlertDialog({ onOpenChange, ...props }: AlertDialogPrimitive.Root.Props) {
  const sound = useUiSound()
  return (
    <AlertDialogPrimitive.Root
      onOpenChange={(open, details) => {
        sound(open ? "open" : "close")
        onOpenChange?.(open, details)
      }}
      {...props}
    />
  )
}

const POPUP =
  "fixed top-1/2 left-1/2 z-50 grid w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-surface-raised p-6 text-foreground shadow-md ring-1 ring-foreground/10 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
const BACKDROP = "fixed inset-0 bg-black/40"
const TITLE = "font-heading text-base leading-snug font-medium text-foreground"
const DESCRIPTION = "text-sm text-muted-foreground"

function DialogContent({ className, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className={BACKDROP} />
      <DialogPrimitive.Popup data-slot="dialog-content" className={cn(POPUP, className)} {...props} />
    </DialogPrimitive.Portal>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn(TITLE, className)} {...props} />
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return <DialogPrimitive.Description data-slot="dialog-description" className={cn(DESCRIPTION, className)} {...props} />
}

function DialogClose(props: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function AlertDialogContent({ className, ...props }: AlertDialogPrimitive.Popup.Props) {
  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Backdrop className={BACKDROP} />
      <AlertDialogPrimitive.Popup data-slot="alert-dialog-content" className={cn(POPUP, className)} {...props} />
    </AlertDialogPrimitive.Portal>
  )
}

function AlertDialogTitle({ className, ...props }: AlertDialogPrimitive.Title.Props) {
  return <AlertDialogPrimitive.Title data-slot="alert-dialog-title" className={cn(TITLE, className)} {...props} />
}

function AlertDialogDescription({ className, ...props }: AlertDialogPrimitive.Description.Props) {
  return (
    <AlertDialogPrimitive.Description data-slot="alert-dialog-description" className={cn(DESCRIPTION, className)} {...props} />
  )
}

function AlertDialogClose(props: AlertDialogPrimitive.Close.Props) {
  return <AlertDialogPrimitive.Close data-slot="alert-dialog-close" {...props} />
}

export {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogClose,
}
