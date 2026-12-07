
import { initializeApp, getApp, getApps } from 'firebase/app';

import {
  initializeAuth,
  getAuth,
} from 'firebase/auth';

import type { Auth } from 'firebase/auth';

// React Native Firebase authentication persistence.
// @ts-ignore
import { getReactNativePersistence } from 'firebase/auth';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { getFirestore } from 'firebase/firestore';

import { getStorage } from 'firebase/storage';

// FindARoom Firebase Web app configuration.
const firebaseConfig = {
  apiKey: 'AIzaSyBFQoc7M1ngMg7XdFG2XLhi_2z66yrw8m8',
  authDomain: 'findaroom-119c0.firebaseapp.com',
  projectId: 'findaroom-119c0',
  storageBucket: 'findaroom-119c0.firebasestorage.app',
  messagingSenderId: '954127350985',
  appId: '1:954127350985:web:e935f48ba306ef552a2118',
};

// Initialize Firebase only once.
const app = getApps().length === 0
  ? initializeApp(firebaseConfig)
  : getApp();

// Initialize Firebase Authentication.
let auth: Auth;

try {
  // Keep login sessions saved on the device.
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (error) {
  // Reuse Authentication if already initialized.
  auth = getAuth(app);
}

// Initialize Firestore.
const db = getFirestore(app);

// Initialize Firebase Storage.
const storage = getStorage(app);

// Export Firebase services.
export { app, auth, db, storage };
