import type { ComponentProps } from "react";
import { Button } from "../components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";

type Props = ComponentProps<typeof Button> & {
  "aria-label": string;
  tooltip?: string;
  side?: ComponentProps<typeof TooltipContent>["side"];
};

/** Provides a tooltip for the desktop's unlabeled icon controls. */
export function IconButton({ tooltip, side, size = "icon-sm", variant = "outline", ...props }: Props) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button size={size} variant={variant} {...props} />} />
      <TooltipContent side={side}>{tooltip ?? props["aria-label"]}</TooltipContent>
    </Tooltip>
  );
}
