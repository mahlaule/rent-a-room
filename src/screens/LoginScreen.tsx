import React, { useState } from 'react';
// Allows this screen to navigate to other screens.
import { useNavigation } from '@react-navigation/native';

// Provides TypeScript types for navigation.
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

// Import the navigation screen names.
import type { RootStackParamList } from '../navigation/RootNavigator';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';

// Import icons for the login form.
import { Ionicons } from '@expo/vector-icons';

// Firebase login and password reset functions.
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth';

// Import our Firebase Authentication connection.
import { auth } from '../services/firebase';

export default function LoginScreen() {
    const navigation =
  useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  // Stores the email address entered by the user.
  const [email, setEmail] = useState<string>('');

  // Stores the password entered by the user.
  const [password, setPassword] = useState<string>('');

  // Controls whether the password is visible or hidden.
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Controls the loading state while Firebase processes login.
  const [loading, setLoading] = useState<boolean>(false);



  // Handles user login using Firebase Authentication.
  const handleLogin = async () => {

    // Check that the user entered both fields.
    if (!email.trim() || !password) {
      Alert.alert('Missing information', 'Please enter your email and password.');
      return;
    }

    // Check whether the email has a valid format.
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email.trim())) {
      Alert.alert('Invalid email', 'Please enter a valid email address.');
      return;
    }

    try {
      // Show a loading state while Firebase checks the login details.
      setLoading(true);

      // Ask Firebase to authenticate the user.
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email.trim().toLowerCase(),
        password
      );

      // Firebase confirms that the user has signed in.
      Alert.alert(
        'Login successful',
        `Welcome back, ${userCredential.user.displayName || 'User'}!`
      );

      // Later we will navigate to the Home Screen after login.

    } catch (error: any) {

      // Convert Firebase errors into understandable messages.
      if (
        error.code === 'auth/invalid-credential' ||
        error.code === 'auth/wrong-password' ||
        error.code === 'auth/user-not-found'
      ) {
        Alert.alert('Login failed', 'Incorrect email or password.');
      } else if (error.code === 'auth/too-many-requests') {
        Alert.alert(
          'Try again later',
          'Too many attempts. Please wait before trying again.'
        );
      } else {
        Alert.alert(
          'Login error',
          error.message || 'Something went wrong.'
        );
      }

    } finally {
      // Stop the loading state whether login succeeds or fails.
      setLoading(false);
    }
  };

  // Sends a password reset email through Firebase.
  const handleForgotPassword = async () => {

    // The user must enter an email before requesting a reset.
    if (!email.trim()) {
      Alert.alert('Enter your email', 'Enter your email address first.');
      return;
    }

    try {
      // Firebase sends a password reset link to the email address.
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());

      Alert.alert(
        'Email sent',
        'Check your email for the password reset link.'
      );

    } catch (error: any) {
      Alert.alert(
        'Password reset failed',
        error.message || 'Please try again.'
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >

        {/* App heading and logo. */}
        <View style={styles.header}>
          <Ionicons name="home-outline" size={55} color="#FFFFFF" />

          <Text style={styles.appName}>Find A Room</Text>

          <Text style={styles.subtitle}>
            Welcome back! Sign in to your account.
          </Text>
        </View>

        {/* Login form container. */}
        <View style={styles.formContainer}>

          <Text style={styles.title}>Login</Text>

          <Text style={styles.description}>
            Enter your details to continue.
          </Text>

          {/* Email address input. */}
          <Text style={styles.label}>Email Address</Text>

          <View style={styles.inputContainer}>
            <Ionicons
              name="mail-outline"
              size={22}
              color="#168044"
            />

            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              value={email}

              // Update the email state whenever the user types.
              onChangeText={setEmail}

              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Password input. */}
          <Text style={styles.label}>Password</Text>

          <View style={styles.inputContainer}>
            <Ionicons
              name="lock-closed-outline"
              size={22}
              color="#168044"
            />

            <TextInput
              style={styles.input}
              placeholder="Enter your password"
              value={password}

              // Update the password state whenever the user types.
              onChangeText={setPassword}

              // Hide or show the password depending on showPassword.
              secureTextEntry={!showPassword}
            />

            {/* Button to show or hide the password. */}
            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
            >
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={22}
                color="#555555"
              />
            </TouchableOpacity>
          </View>

          {/* Forgot password link. */}
          <TouchableOpacity
            style={styles.forgotButton}
            onPress={handleForgotPassword}
          >
            <Text style={styles.forgotText}>Forgot Password?</Text>
          </TouchableOpacity>

          {/* Login button. */}
          <TouchableOpacity
            style={styles.loginButton}
            onPress={handleLogin}
            disabled={loading}
          >
            <Text style={styles.loginButtonText}>
              {loading ? 'Signing In...' : 'Sign In'}
            </Text>
          </TouchableOpacity>

          {/* Link back to registration. */}
          <View style={styles.registerContainer}>
            <Text style={styles.registerText}>
              Don't have an account?
            </Text>

            <TouchableOpacity
             onPress={() => navigation.navigate('Register')}
            >
              <Text style={styles.registerLink}> Register</Text>
            </TouchableOpacity>
          </View>

        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Styling for the Login Screen.
const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#F5F7F5',
  },

  scrollContent: {
    flexGrow: 1,
    paddingBottom: 30,
  },

  header: {
    backgroundColor: '#123B2A',
    paddingTop: 55,
    paddingBottom: 40,
    alignItems: 'center',
    borderBottomLeftRadius: 45,
    borderBottomRightRadius: 45,
  },

  appName: {
    fontSize: 29,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginTop: 10,
  },

  subtitle: {
    fontSize: 14,
    color: '#FFFFFF',
    marginTop: 8,
  },

  formContainer: {
    backgroundColor: '#FFFFFF',
    margin: 20,
    padding: 22,
    borderRadius: 18,
    elevation: 4,
  },

  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#123B2A',
    textAlign: 'center',
  },

  description: {
    fontSize: 14,
    color: '#777777',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 25,
  },

  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 15,
    color: '#333333',
  },

  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CCCCCC',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 52,
  },

  input: {
    flex: 1,
    marginLeft: 10,
    fontSize: 15,
    color: '#222222',
  },

  forgotButton: {
    alignSelf: 'flex-end',
    marginTop: 15,
  },

  forgotText: {
    color: '#168044',
    fontWeight: '600',
  },

  loginButton: {
    backgroundColor: '#168044',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 25,
  },

  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },

  registerContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 25,
  },

  registerText: {
    color: '#555555',
  },

  registerLink: {
    color: '#168044',
    fontWeight: 'bold',
  },
});