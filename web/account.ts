import type { Account } from "./auth";
import "./account.css";

export async function readSession(): Promise<{
  account: Account | null;
  google: boolean;
}> {
  const response = await fetch("./api/session", { cache: "no-store" });
  if (!response.ok) throw new Error("Session unavailable");
  return response.json();
}

const dialog = document.createElement("dialog");
dialog.className = "account-menu";
dialog.ariaLabel = "Account";
dialog.innerHTML = `<h2></h2><p></p><a href="./admin" hidden>Administration</a><button class="action"></button><button>Cancel</button>`;
const [action, cancel] = dialog.querySelectorAll("button");
const message = dialog.querySelector("p")!;
const trigger = document.createElement("button");
trigger.className = "account-trigger";
trigger.ariaLabel = "Account";
trigger.title = "Account";
trigger.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/></svg>`;
document.body.append(trigger, dialog);
export { trigger as accountTrigger };
let user: Account | null = null;
let configured = false;
const changes = new BroadcastChannel("alwayspcn-session");

const listeners = new Set<(account: Account | null) => void>();
export function onAccountChange(listener: (account: Account | null) => void) {
  listeners.add(listener);
  listener(user);
  return () => listeners.delete(listener);
}
function reset() {
  user = null;
  dialog.close();
  document.body.replaceChildren();
  listeners.forEach((listener) => listener(null));
  location.replace(new URL("./", location.href));
}
async function refresh() {
  const session = await readSession();
  if (user && session.account?.id !== user.id) return reset();
  const changed =
    session.account?.id !== user?.id || session.account?.admin !== user?.admin;
  user = session.account;
  if (changed) listeners.forEach((listener) => listener(user));
  configured = session.google;
  trigger.classList.toggle("signed-in", !!user);
  if (user && dialog.open && !dialog.dataset.signedIn) dialog.close();
}

function check() {
  refresh().catch(() => {
    if (user) reset();
  });
}
changes.onmessage = ({ data }) =>
  data === "logout" && user ? reset() : check();
window.addEventListener("pageshow", check);
window.addEventListener("focus", check);
setInterval(() => {
  if (user) check();
}, 30000);

export async function showAccount(
  reason = "Sign in to access your account on this map.",
) {
  try {
    await refresh();
    dialog.querySelector("h2")!.textContent = user
      ? "Your account"
      : "Guest workspace";
    dialog.dataset.signedIn = user?.id ?? "";
    dialog.querySelector("a")!.hidden = !user?.admin;
    message.textContent = user
      ? "Account ID " + user.id
      : configured
        ? reason
        : "Google sign-in is unavailable on this server. You can still explore as a guest.";
    action.textContent = user ? "Log out" : "Sign in with Google";
    action.hidden = !user && !configured;
  } catch {
    message.textContent =
      "Could not check your account. Try again when connected.";
    action.hidden = true;
  }
  dialog.showModal();
}
trigger.onclick = () => showAccount();
let popup: Window | null;
dialog.onclose = () => popup?.close();
cancel.onclick = () => dialog.close();
action.onclick = async () => {
  action.disabled = true;
  try {
    const loggingOut = !!user;
    const callbackURL = new URL("./auth-return", location.href).href;
    if (!loggingOut) {
      popup = window.open("", "_blank", "popup,width=480,height=650");
      if (!popup) throw new Error();
      popup.opener = null;
    }
    const response = await fetch(
      "./api/auth/" + (loggingOut ? "sign-out" : "sign-in/social"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          loggingOut
            ? {}
            : {
                provider: "google",
                callbackURL,
                errorCallbackURL: callbackURL,
                disableRedirect: true,
              },
        ),
      },
    );
    if (!response.ok) throw new Error();
    if (loggingOut) {
      changes.postMessage("logout");
      reset();
      return;
    }
    popup!.location.href = (await response.json()).url;
    while (!popup!.closed)
      await new Promise((resolve) => setTimeout(resolve, 500));
    await refresh();
    if (user) changes.postMessage("login");
    else dialog.close();
  } catch {
    popup?.close();
    message.textContent = user
      ? "Logout failed. Please try again."
      : "Could not sign in. Allow pop-ups and try again.";
  } finally {
    action.disabled = false;
  }
};
