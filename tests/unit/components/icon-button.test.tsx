import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DropdownMenu } from "@golfo/ui";
import { expect, it } from "vitest";

import { IconButton } from "@/components/navigation/icon-button";

const LABEL = "Eliminar canal de prueba";

it("names an icon-only button and explains it with a tooltip on hover", async () => {
  const user = userEvent.setup();
  render(
    <IconButton label={LABEL}>
      <svg aria-hidden />
    </IconButton>
  );
  const button = screen.getByRole("button", { name: LABEL });

  await user.hover(button);

  expect(await screen.findByRole("tooltip")).toHaveTextContent(LABEL);
  expect(button).not.toHaveAttribute("title");
});

it("keeps the button usable as a trigger that passes its own props", async () => {
  const user = userEvent.setup();
  let clicks = 0;
  render(
    <IconButton label={LABEL} onClick={() => (clicks += 1)}>
      <svg aria-hidden />
    </IconButton>
  );

  await user.click(screen.getByRole("button", { name: LABEL }));

  expect(clicks).toBe(1);
});

it("does not reopen its tooltip when a menu it triggers hands focus back", async () => {
  const user = userEvent.setup();
  render(
    <DropdownMenu
      label="Acciones de prueba"
      items={[{ label: "Editar", onSelect: () => undefined }]}
      trigger={
        <IconButton label={LABEL}>
          <svg aria-hidden />
        </IconButton>
      }
    />
  );

  await user.click(screen.getByRole("button", { name: LABEL }));
  await user.click(await screen.findByRole("menuitem", { name: "Editar" }));
  await user.unhover(screen.getByRole("button", { name: LABEL }));

  expect(screen.getByRole("button", { name: LABEL })).toHaveFocus();
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
});
