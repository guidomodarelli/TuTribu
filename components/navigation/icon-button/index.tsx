"use client";

import { useRef, useState, type Ref } from "react";

import { Button, Tooltip, type ButtonProps, type TooltipProps } from "@golfo/ui";

/** Keys that activate a button or open the menu it triggers. */
const ACTIVATION_KEYS = new Set(["Enter", " ", "ArrowDown", "ArrowUp"]);

export type IconButtonProps = Omit<ButtonProps, "aria-label" | "title"> & {
  /** Accessible name and tooltip text: says what the button does. */
  label: string;
  /** Side of the button the tooltip prefers. */
  tooltipSide?: TooltipProps["side"];
};

/** Points a forwarded ref, in either of its forms, at a node. */
function assignRef<Node>(ref: Ref<Node> | undefined, node: Node | null) {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

/**
 * Button that shows only an icon: it carries its accessible name and a
 * tooltip with the same text, so the name is written once and every icon-only
 * button in the product explains itself on hover and on keyboard focus.
 *
 * It also works as the trigger of a menu or popover (it forwards its props and
 * ref to the button). When that menu closes the browser gives focus back to the
 * button; the tooltip must not open then, because it would stay open behind
 * whatever the menu opened (a dialog would need a second Escape to close).
 *
 * @param props - Button props plus the `label` shown as name and tooltip.
 * @returns The button wrapped in its tooltip.
 */
export function IconButton({ label, ref, tooltipSide, onKeyDown, onPointerDown, onPointerEnter, ...buttonProps }: IconButtonProps) {
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);
  const wasActivatedRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  return (
    <Tooltip
      content={label}
      onOpenChange={(nextOpen) => {
        const isFocusReturnAfterActivation = nextOpen && wasActivatedRef.current && !buttonRef.current?.matches(":hover");
        if (isFocusReturnAfterActivation) wasActivatedRef.current = false;
        setIsTooltipOpen(nextOpen && !isFocusReturnAfterActivation);
      }}
      open={isTooltipOpen}
      side={tooltipSide}
    >
      <Button
        {...buttonProps}
        aria-label={label}
        onKeyDown={(event) => {
          if (ACTIVATION_KEYS.has(event.key)) wasActivatedRef.current = true;
          onKeyDown?.(event);
        }}
        onPointerDown={(event) => {
          wasActivatedRef.current = true;
          onPointerDown?.(event);
        }}
        onPointerEnter={(event) => {
          wasActivatedRef.current = false;
          onPointerEnter?.(event);
        }}
        ref={(node) => {
          buttonRef.current = node;
          assignRef(ref, node);
        }}
      />
    </Tooltip>
  );
}
