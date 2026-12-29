import { X, Minimize2, Maximize2, ChevronDown, ChevronUp } from "lucide";
import { icon } from "./icons";
import { nationalMap } from "./public-map";
export function createPanel(root: HTMLElement) {
  type Reason = "dismiss" | "replace";
  let restore: (() => void) | undefined;
  let dismiss: ((reason: Reason) => void) | undefined;

  function close(reason: Reason = "dismiss") {
    if (dismiss && history.state?.panel) history.back();
    dismiss?.(reason);
    dismiss = undefined;
  }

  function open(
    content: HTMLElement,
    trigger: HTMLElement,
    onClose: (reason: Reason) => void,
  ) {
    if (!dismiss) history.pushState({ panel: true }, "");
    dismiss?.("replace");
    const dialog = document.createElement("dialog");
    dialog.className = "workspace-panel";
    dialog.ariaLabel = content.ariaLabel;
    const button = document.createElement("button");
    button.className = "dismiss";
    button.ariaLabel = "Close panel";
    if (nationalMap()) button.append(icon(X));
    else button.textContent = "×";
    button.onclick = () => close();
    const bar = document.createElement("div");
    bar.className = "panel-bar";
    const collapse = document.createElement("button");
    const expand = document.createElement("button");
    function resize(size: "collapsed" | "expanded" | "medium") {
      dialog.dataset.size = size;
      collapse.textContent = size === "collapsed" ? "Restore" : "Collapse";
      expand.textContent = size === "expanded" ? "Restore" : "Expand";
      if (nationalMap()) {
        for (const button of [collapse, expand])
          button.ariaLabel = button.title = button.textContent!;
        collapse.replaceChildren(
          icon(size === "collapsed" ? ChevronUp : ChevronDown, 19),
        );
        expand.replaceChildren(
          icon(size === "expanded" ? Minimize2 : Maximize2, 18),
        );
      }
    }
    collapse.onclick = () =>
      resize(dialog.dataset.size === "collapsed" ? "medium" : "collapsed");
    expand.onclick = () =>
      resize(dialog.dataset.size === "expanded" ? "medium" : "expanded");
    resize("medium");
    restore = () => {
      if (dialog.dataset.size === "expanded") resize("medium");
    };
    bar.append(collapse, expand, button);
    dialog.append(bar, content);
    root.append(dialog);
    dialog.show();
    (content.querySelector<HTMLElement>("[autofocus]") ?? button).focus();

    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog:modal"))
        close();
    }
    window.addEventListener("keydown", escape);
    function back() {
      dismiss?.("dismiss");
      dismiss = undefined;
    }
    window.addEventListener("popstate", back);
    dismiss = (reason) => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("popstate", back);
      restore = undefined;
      dialog.remove();
      onClose(reason);
      if (reason === "dismiss") trigger.focus();
    };
  }
  return { open, close, restore: () => restore?.() };
}

export type Panel = ReturnType<typeof createPanel>;
