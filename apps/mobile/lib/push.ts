import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { post } from "./api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Подписка на события города (ТЗ 3.2). Токен уходит на сервер вместе с городом. */
export async function enablePush(deviceId: string, citySlug: string): Promise<boolean> {
  if (!Device.isDevice) return false;
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return false;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
  await post(`/devices/${deviceId}`, { pushToken: token, citySlug, pushOn: true });
  return true;
}

export async function disablePush(deviceId: string) {
  await post(`/devices/${deviceId}`, { pushOn: false });
}
