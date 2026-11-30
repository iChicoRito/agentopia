import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "cn"
import { useUiSound } from "../../sound/scope"

function Switch({ className, onCheckedChange, sound: withSound = true, ...props }: SwitchPrimitive.Root.Props & { sound?: boolean }) {
  const sound = useUiSound()
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent bg-foreground/25 p-px transition-colors outline-none after:absolute after:-inset-x-2 after:-inset-y-2 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-checked:bg-primary",
        className
      )}
      onCheckedChange={(checked, details) => {
        if (withSound) sound(checked ? "toggle" : "toggleOff")
        onCheckedChange?.(checked, details)
      }}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-4 rounded-full bg-white shadow-sm ring-0 transition-transform data-checked:translate-x-4 dark:bg-foreground dark:data-checked:bg-primary-foreground"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
