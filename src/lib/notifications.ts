/** Notificações do navegador → toast nativo do Windows quando permitido. */

export type NotifyPayload = {
  title: string;
  body?: string;
  tag?: string;
};

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function ensureNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported" as const;
  if (Notification.permission === "granted") return "granted" as const;
  if (Notification.permission === "denied") return "denied" as const;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function notifyWindows(payload: NotifyPayload) {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") return false;

  try {
    const n = new Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: "/nexa-logo-icon.png",
      badge: "/nexa-logo-icon.png",
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
