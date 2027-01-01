import type { Account } from "./auth";
import "./account.css";

export async function readSession(): Promise<{
  account: Account | null;
  google: boolean;
  authOrigin?: string;
}> {
  const response = await fetch("/api/session", { cache: "no-store" });
  if (!response.ok) throw new Error("Session unavailable");
  return response.json();
}

const dialog = document.createElement("dialog");
dialog.className = "account-menu";
dialog.ariaLabel = "Account";
dialog.innerHTML = `<h2></h2><p></p><button class="action"></button><button>Cancel</button>`;
const [action, cancel] = dialog.querySelectorAll("button");
const message = dialog.querySelector("p")!;
const trigger = document.createElement("button");
trigger.className = "account-trigger";
trigger.ariaLabel = "Account";
trigger.title = "Account";
trigger.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/></svg>`;
document.body.append(dialog);
export { trigger as accountTrigger };
let user: Account | null = null;
let signInIssue = "";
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
  location.replace("/");
}
async function refresh() {
  const session = await readSession();
  if (user && session.account?.id !== user.id) return reset();
  const changed =
    session.account?.id !== user?.id || session.account?.admin !== user?.admin;
  user = session.account;
  if (changed) listeners.forEach((listener) => listener(user));
  signInIssue = !session.google
    ? "Google sign-in is unavailable on this server. You can still explore as a guest."
    : session.authOrigin && session.authOrigin !== location.origin
      ? "Google sign-in is set up for a different site. Ask the site owner to check APCN_URL."
      : "";
  trigger.title = user ? "Your account" : "Account";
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
    message.textContent = user
      ? "Account ID " + user.id
      : signInIssue || reason;
    action.textContent = user ? "Log out" : "Sign in with Google";
    action.hidden = !user && !!signInIssue;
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
    const callbackURL = location.origin + "/auth-return";
    if (!loggingOut) {
      popup = window.open("", "_blank", "popup,width=480,height=650");
      if (!popup) {
        message.textContent = "Allow pop-ups for this site and try again.";
        return;
      }
      popup.opener = null;
    }
    const response = await fetch(
      "/api/auth/" + (loggingOut ? "sign-out" : "sign-in/social"),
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
      : "Could not start Google sign-in. Please try again later.";
  } finally {
    action.disabled = false;
  }
};
