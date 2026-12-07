
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

// Controls how notifications appear when the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

// Requests permission and obtains the device's Expo Push Token.
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  try {
    // Push notifications require a physical device.
    if (!Device.isDevice) {
      console.log('Push notifications require a physical device.');
      return null;
    }

    // Create the Android notification channel before requesting a token.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#123B2A',
      });
    }

    // Check existing notification permissions.
    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();

    let finalStatus = existingStatus;

    // Ask the user for permission if it has not been granted.
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    // Stop if permission is denied.
    if (finalStatus !== 'granted') {
      console.log('Notification permission was not granted.');
      return null;
    }

    // Get the Expo project ID.
    const projectId =
      Constants.easConfig?.projectId ??
      Constants.expoConfig?.extra?.eas?.projectId;

    if (!projectId) {
      throw new Error('Expo project ID was not found.');
    }

    // Generate the unique push token for this device.
    const token = await Notifications.getExpoPushTokenAsync({
      projectId,
    });

    console.log('Expo Push Token:', token.data);

    return token.data;
  } catch (error) {
    console.error('Push notification registration failed:', error);
    return null;
  }
}

// Saves the user's push token in their Firestore profile.
export async function savePushTokenToFirestore(
  uid: string,
  pushToken: string
): Promise<void> {
  try {
    // Each user's token is stored in users/{uid}.
    await updateDoc(doc(db, 'users', uid), {
      expoPushToken: pushToken,
    });

    console.log('Push token saved successfully.');
  } catch (error) {
    console.error('Could not save push token:', error);
    throw error;
  }
}
