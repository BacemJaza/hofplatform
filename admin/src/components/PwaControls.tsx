import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui";

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

function decodeKey(value: string): Uint8Array {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function PwaControls() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.ready.then(async (ready) => {
      setRegistration(ready);
      setSubscription(await ready.pushManager.getSubscription());
    }).catch(() => setMessage("Push notifications are unavailable in this browser."));

    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const enableNotifications = async () => {
    if (!registration || !("Notification" in window)) {
      setMessage("Install or open this app in a browser that supports notifications.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { publicKey } = await api.notifications.publicKey();
      if (!publicKey) {
        setMessage("Push keys are not configured on the server yet.");
        return;
      }
      const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage("Notification permission was not granted.");
        return;
      }
      const current = await registration.pushManager.getSubscription();
      const next = current || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeKey(publicKey) as BufferSource,
      });
      await api.notifications.subscribe(next.toJSON() as {
        endpoint: string;
        expirationTime: number | null;
        keys: { p256dh: string; auth: string };
      });
      setSubscription(next);
      setMessage("Order alerts are on for this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not enable order alerts.");
    } finally {
      setBusy(false);
    }
  };

  const disableNotifications = async () => {
    if (!subscription) return;
    setBusy(true);
    setMessage("");
    try {
      await api.notifications.unsubscribe(subscription.endpoint);
      await subscription.unsubscribe();
      setSubscription(null);
      setMessage("Order alerts are off for this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not turn off order alerts.");
    } finally {
      setBusy(false);
    }
  };

  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <div className="space-y-2 border-b border-white/10 px-3 py-3">
      {installPrompt && <Button variant="sidebar" onClick={install}>Install admin app</Button>}
      {subscription ? (
        <Button variant="sidebar" disabled={busy} onClick={disableNotifications}>Turn off order alerts</Button>
      ) : (
        <Button variant="sidebar" disabled={busy || !registration} onClick={enableNotifications}>
          {busy ? "Please wait…" : "Enable order alerts"}
        </Button>
      )}
      {message && <p className="px-3 text-xs leading-relaxed text-sidebar-fg/60" role="status">{message}</p>}
      {!installPrompt && /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches && (
        <p className="px-3 text-xs leading-relaxed text-sidebar-fg/60">To install on iPhone, use Share → Add to Home Screen.</p>
      )}
    </div>
  );
}
