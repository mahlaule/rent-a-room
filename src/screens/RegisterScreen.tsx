import React, { useState } from 'react';

import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../services/firebase"

// Allows the registration screen to navigate to Login.
import { useNavigation } from '@react-navigation/native';

// Provides TypeScript navigation types.
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

// Import our navigation screen names.
import type { RootStackParamList } from '../navigation/RootNavigator';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';

// Define the account types supported by Find A Room.
type UserRole = 'Tenant' | 'Landlord' | 'Business Owner';

export default function RegisterScreen() {

  const navigation =
  useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  // useState stores the user's full name.
  // setFullName updates the value when the user types.
  const [fullName, setFullName] = useState<string>('');

  // Store the user's email address.
  const [email, setEmail] = useState<string>('');

  // Store the user's phone number.
  const [phone, setPhone] = useState<string>('');

  // Store the password entered by the user.
  const [password, setPassword] = useState<string>('');

  // Stores the confirmation password.
  const [confirmPassword, setConfirmPassword] = useState<string>('');

  // Store the selected account type.
  // Initially, Tenant is selected.
  const [role, setRole] = useState<UserRole>('Tenant');

  // This function runs when the user presses Register.


  
const handleRegister = async () => {

  // 1. Check that all fields are completed.
  if (
    !fullName.trim() ||
    !email.trim() ||
    !phone.trim() ||
    !password ||
    !confirmPassword
  ) {
    Alert.alert('Required fields', 'Please complete all fields.');
    return;
  }

  // 2. Check the user's full name.
  if (fullName.trim().length < 2) {
    Alert.alert('Invalid name', 'Please enter your full name.');
    return;
  }

  // 3. Check that the email has a valid format.
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(email.trim())) {
    Alert.alert('Invalid email', 'Please enter a valid email address.');
    return;
  }

  // 4. Validate a South African mobile number.
  // Accepts formats such as 0821234567 or +27821234567.
  const phonePattern = /^(?:\+27|0)[6-8][0-9]{8}$/;

  if (!phonePattern.test(phone.trim())) {
    Alert.alert(
      'Invalid phone number',
      'Enter a valid South African mobile number.'
    );
    return;
  }

  // 5. Check password length.
  if (password.length < 8) {
    Alert.alert(
      'Weak password',
      'Your password must contain at least 8 characters.'
    );
    return;
  }

  // 6. Make sure both passwords match.
  if (password !== confirmPassword) {
    Alert.alert('Password mismatch', 'Your passwords do not match.');
    return;
  }

  // 7. Check that the user selected an account role.
  if (!['Tenant', 'Landlord', 'Business Owner'].includes(role)) {
    Alert.alert('Select a role', 'Please select your account type.');
    return;
  }

  try {
    // Create the account in Firebase Authentication.
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email.trim().toLowerCase(),
      password
    );

    // Get the newly created user's unique ID.
    const user = userCredential.user;

    // Save the user's display name.
    await updateProfile(user, {
      displayName: fullName.trim(),
    });

    // Save additional user information in Firestore.
    await setDoc(doc(db, 'users', user.uid), {
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      role: role,
      createdAt: serverTimestamp(),
    });

    Alert.alert(
      'Success',
      'Your Find A Room account has been created!'
    );

  } catch (error: any) {

    // Convert Firebase errors into friendly messages.
    if (error.code === 'auth/email-already-in-use') {
      Alert.alert(
        'Account already exists',
        'This email is already registered. Please sign in instead.'
      );
    } else if (error.code === 'auth/invalid-email') {
      Alert.alert('Invalid email', 'Please check your email address.');
    } else if (error.code === 'auth/weak-password') {
      Alert.alert('Weak password', 'Please choose a stronger password.');
    } else {
      Alert.alert(
        'Registration failed',
        error.message || 'Please try again.'
      );
    }
  }
};

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}
    keyboardShouldPersistTaps='handled'
    
    
    >

      {/* Application heading */}
      <View style={styles.header}>
        <Text style={styles.logo}>Find A Room</Text>
        <Text style={styles.subtitle}>
          Create your account and get started.
        </Text>
      </View>

      <View style={styles.form}>

        <Text style={styles.heading}>Create Account</Text>

        {/* Full name input */}
        <Text style={styles.label}>Full Name</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your full name"
          value={fullName}
          onChangeText={setFullName}
        />

        {/* Email input */}
        <Text style={styles.label}>Email Address</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your email"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />

        {/* Phone number input */}
        <Text style={styles.label}>Phone Number</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 0712345678"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
        />

        {/* Password input */}
        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          placeholder="Create a password"
          secureTextEntry={true}
          value={password}
          onChangeText={setPassword}
        />

        {/* Allows the user to confirm their password. */}
        <TextInput
          placeholder="Confirm Password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry={true}
          style={styles.input}
        />

        {/* Account role selection */}
        <Text style={styles.label}>I want to register as:</Text>

        {/* Create a button for each account type. */}
        {(['Tenant', 'Landlord', 'Business Owner'] as UserRole[]).map(
          (item) => (

            <TouchableOpacity
              key={item}
              style={[
                styles.roleButton,

                // Highlight the account type currently selected.
                role === item && styles.selectedRole,
              ]}
              onPress={() => setRole(item)}
            >
              <Text
                style={[
                  styles.roleText,
                  role === item && styles.selectedRoleText,
                ]}
              >
                {item}
              </Text>
            </TouchableOpacity>

          )
        )}

        {/* Register button */}
        <TouchableOpacity
          style={styles.registerButton}
          onPress={handleRegister}
        >
          <Text style={styles.registerButtonText}>
            Create Account
          </Text>
        </TouchableOpacity>
<TouchableOpacity
// Take existing users to the Login Screen.
onPress={() => navigation.navigate('Login')}
>
        <Text style={styles.footer}>
          Already have an account? Sign in
        </Text>
        </TouchableOpacity>

      </View>
    </ScrollView>
  );
}

// Styles control the appearance of the registration screen.
const styles = StyleSheet.create({
  scrollContent:{
    flexGrow:1,
    paddingBottom:60,
  },

  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
  },

  header: {
    backgroundColor: '#123B2A',
    padding: 25,
    paddingTop: 50,
  },

  logo: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: 'bold',
  },

  subtitle: {
    color: '#FFFFFF',
    marginTop: 8,
  },

  form: {
    padding: 20,
  },

  heading: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 20,
  },

  label: {
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 8,
    marginTop: 15,
    color: '#333333',
  },

  input: {
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DDDDDD',
  },

  roleButton: {
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#DDDDDD',
  },

  selectedRole: {
    backgroundColor: '#123B2A',
    borderColor: '#123B2A',
  },

  roleText: {
    color: '#333333',
    fontWeight: 'bold',
  },

  selectedRoleText: {
    color: '#FFFFFF',
  },

  registerButton: {
    backgroundColor: '#123B2A',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 25,
    
  },

  registerButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',

  },

  footer: {
    textAlign: 'center',
    marginTop: 20,
    marginBottom: 30,
    color: '#123B2A',
  },

});