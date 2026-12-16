export function createPanel(root: HTMLElement) {
  let dismiss: (() => void) | undefined;

  function close() {
    if (dismiss && history.state?.panel) history.back();
    dismiss?.();
    dismiss = undefined;
  }

  function open(
    content: HTMLElement,
    trigger: HTMLElement,
    onClose: () => void,
  ) {
    if (!dismiss) history.pushState({ panel: true }, "");
    dismiss?.();
    const dialog = document.createElement("dialog");
    dialog.className = "workspace-panel";
    dialog.ariaLabel = content.ariaLabel;
    const button = document.createElement("button");
    button.className = "dismiss";
    button.ariaLabel = "Close panel";
    button.textContent = "×";
    button.onclick = close;
    dialog.append(button, content);
    root.append(dialog);
    dialog.show();
    (content.querySelector<HTMLElement>("[autofocus]") ?? button).focus();

    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", escape);
    function back() {
      dismiss?.();
      dismiss = undefined;
    }
    window.addEventListener("popstate", back);
    dismiss = () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("popstate", back);
      dialog.remove();
      onClose();
      trigger.focus();
    };
  }
  return { open, close };
}

export type Panel = ReturnType<typeof createPanel>;
