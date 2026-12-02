import { Capacitor } from '@capacitor/core';
import { IS_ARTIFACT } from './platform';

/**
 * "Send it to me": a system notification when new finds arrive.
 * iOS app: native local notifications. Web / installed web app: the Notification API.
 */
export async function notificationsAllowed(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    return (await LocalNotifications.checkPermissions()).display === 'granted';
  }
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

export async function requestNotifications(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  }
  if (typeof Notification === 'undefined') return false;
  return (await Notification.requestPermission()) === 'granted';
}

export async function notify(title: string, body: string, onOpen?: () => void) {
  if (IS_ARTIFACT || !(await notificationsAllowed())) return;
  if (Capacitor.isNativePlatform()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.schedule({ notifications: [{ id: Date.now() % 2147483647, title, body }] });
    if (onOpen) await LocalNotifications.addListener('localNotificationActionPerformed', () => onOpen());
    return;
  }
  const n = new Notification(title, { body, icon: `${import.meta.env.BASE_URL}icon-192.png`, tag: 'hanger-finds' });
  n.onclick = () => {
    window.focus();
    onOpen?.();
    n.close();
  };
}

export const notificationsSupported = () => !IS_ARTIFACT && (Capacitor.isNativePlatform() || typeof Notification !== 'undefined');
