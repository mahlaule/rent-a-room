
import React, { useEffect, useRef, useState } from 'react';

import {
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';

import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { onAuthStateChanged, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';

import {
  doc,
  onSnapshot,
} from 'firebase/firestore';

import { auth, db } from '../services/firebase';

import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import AppNavigator from './AppNavigator';

import {
  registerForPushNotificationsAsync,
  savePushTokenToFirestore,
} from '../services/notifications';

// Login and registration navigation routes.
export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

// Account status states used while checking Firestore.
type AccountStatus = 'Loading' | 'Active' | 'Suspended' | 'Error';

export default function RootNavigator() {
  // Stores the currently authenticated Firebase user.
  const [user, setUser] = useState<User | null>(null);

  // Controls the initial authentication loading screen.
  const [loading, setLoading] = useState(true);

  // Stores whether the account is active or suspended.
  const [accountStatus, setAccountStatus] =
    useState<AccountStatus>('Loading');

  // Stores the suspension reason returned by Firestore.
  const [suspensionReason, setSuspensionReason] = useState('');

  // Prevents repeated push notification registration.
  const registeredPushUid = useRef<string | null>(null);

  // STEP 1: Listen for Firebase Authentication changes.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (currentUser) => {
        setUser(currentUser);
        setLoading(false);

        // Every new login must first check account status.
        setAccountStatus(
          currentUser ? 'Loading' : 'Active',
        );

        setSuspensionReason('');
      },
      (error) => {
        console.log('Authentication error:', error);

        setUser(null);
        setAccountStatus('Active');
        setLoading(false);
      },
    );

    return unsubscribe;
  }, []);

  // STEP 2: Check the user's account status in Firestore.
  useEffect(() => {
    if (!user) {
      setAccountStatus('Active');
      return;
    }

    // Listen to the signed-in user's profile document.
    const userRef = doc(db, 'users', user.uid);

    const unsubscribe = onSnapshot(
      userRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          // Do not allow access if the user profile is missing.
          setAccountStatus('Error');
          return;
        }

        const userData = snapshot.data();

        // Accounts without accountStatus are Active by default.
        const status =
          userData.accountStatus === 'Suspended'
            ? 'Suspended'
            : 'Active';

        setAccountStatus(status);

        setSuspensionReason(
          typeof userData.suspensionReason === 'string'
            ? userData.suspensionReason
            : '',
        );
      },
      (error) => {
        console.log('Account status error:', error);

        // Fail safely if the account status cannot be checked.
        setAccountStatus('Error');
      },
    );

    return unsubscribe;
  }, [user]);

  // STEP 3: Register push notifications only for active accounts.
  useEffect(() => {
    if (!user || accountStatus !== 'Active') {
      return;
    }

    // Do not register the same user's push token repeatedly.
    if (registeredPushUid.current === user.uid) {
      return;
    }

    registeredPushUid.current = user.uid;

    const registerNotifications = async () => {
      try {
        const pushToken =
          await registerForPushNotificationsAsync();

        if (pushToken) {
          await savePushTokenToFirestore(
            user.uid,
            pushToken,
          );
        }
      } catch (error) {
        console.log(
          'Notification registration error:',
          error,
        );
      }
    };

    registerNotifications();
  }, [user, accountStatus]);

  // STEP 4: Sign out the suspended user.
  const handleSignOut = async () => {
    try {
      await signOut(auth);

      // Reset local account information.
      setUser(null);
      setSuspensionReason('');
      setAccountStatus('Active');
      registeredPushUid.current = null;
    } catch (error) {
      console.log('Sign out error:', error);
    }
  };

  // Show a loading screen while checking authentication.
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#123B2A" />

        <Text style={styles.loadingText}>
          Loading Find A Room...
        </Text>
      </View>
    );
  }

  // STEP 5: If signed in, wait until Firestore status is checked.
  if (user && accountStatus === 'Loading') {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#123B2A" />

        <Text style={styles.loadingText}>
          Checking your account...
        </Text>
      </View>
    );
  }

  // STEP 6: Block access if account is suspended.
  if (user && accountStatus === 'Suspended') {
    return (
      <View style={styles.suspendedContainer}>
        <View style={styles.suspendedIcon}>
          <Text style={styles.suspendedIconText}>!</Text>
        </View>

        <Text style={styles.suspendedTitle}>
          Account Suspended
        </Text>

        <Text style={styles.suspendedMessage}>
          Your Find A Room account has been temporarily suspended.
        </Text>

        <View style={styles.reasonCard}>
          <Text style={styles.reasonTitle}>
            Reason for suspension
          </Text>

          <Text style={styles.reasonText}>
            {suspensionReason ||
              'Please contact the Find A Room administration team for more information.'}
          </Text>
        </View>

        <Text style={styles.contactMessage}>
          If you believe this suspension is incorrect, please contact the administration team.
        </Text>

        <TouchableOpacity
          style={styles.signOutButton}
          onPress={handleSignOut}
        >
          <Text style={styles.signOutButtonText}>
            Sign Out
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // If Firestore cannot confirm account status, block access.
  if (user && accountStatus === 'Error') {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorTitle}>
          Unable to verify your account
        </Text>

        <Text style={styles.errorMessage}>
          Please check your internet connection or contact support.
        </Text>

        <TouchableOpacity
          style={styles.signOutButton}
          onPress={handleSignOut}
        >
          <Text style={styles.signOutButtonText}>
            Sign Out
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // STEP 7: Only active authenticated users can enter the app.
  if (user && accountStatus === 'Active') {
    return <AppNavigator uid={user.uid} />;
  }

  // STEP 8: Users who are not signed in see Login and Register.
  return (
    <Stack.Navigator
      initialRouteName="Login"
      screenOptions={{ headerShown: false }}
    >
      <Stack.Screen
        name="Login"
        component={LoginScreen}
      />

      <Stack.Screen
        name="Register"
        component={RegisterScreen}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F7F5',
    padding: 25,
  },

  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#123B2A',
    fontWeight: '600',
    textAlign: 'center',
  },

  suspendedContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F7F5',
    padding: 25,
  },

  suspendedIcon: {
    width: 75,
    height: 75,
    borderRadius: 38,
    backgroundColor: '#FCE8E8',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },

  suspendedIconText: {
    fontSize: 42,
    fontWeight: 'bold',
    color: '#B00020',
  },

  suspendedTitle: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#B00020',
    marginBottom: 12,
    textAlign: 'center',
  },

  suspendedMessage: {
    fontSize: 15,
    color: '#444',
    textAlign: 'center',
    lineHeight: 23,
  },

  reasonCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 18,
    marginTop: 25,
    borderLeftWidth: 4,
    borderLeftColor: '#B00020',
  },

  reasonTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 8,
  },

  reasonText: {
    fontSize: 14,
    color: '#555',
    lineHeight: 22,
  },

  contactMessage: {
    fontSize: 13,
    color: '#777',
    textAlign: 'center',
    marginTop: 20,
    lineHeight: 20,
  },

  signOutButton: {
    width: '100%',
    backgroundColor: '#123B2A',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 25,
  },

  signOutButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },

  errorTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#B00020',
    textAlign: 'center',
  },

  errorMessage: {
    fontSize: 14,
    color: '#555',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 21,
  },
});
