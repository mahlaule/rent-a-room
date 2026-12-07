
import React, { useEffect, useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';

import { onAuthStateChanged, signOut, User, updateProfile } from 'firebase/auth';

import { doc, getDoc, setDoc } from 'firebase/firestore';

import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';

import { auth, db } from '../services/firebase';

// Reuse the same Cloudinary configuration as AddBusinessScreen.
const CLOUD_NAME = 'zvckk96p';
const UPLOAD_PRESET = 'findaroom_rooms_unsigned';

// User information stored in Firestore.
interface UserProfile {
  fullName?: string;
  phone?: string;
  role?: string;
  photoURL?: string;
}

export default function AccountScreen() {

  // Stores the currently logged-in Firebase user.
  const [user, setUser] = useState<User | null>(null);

  // Stores additional user information from Firestore.
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Stores the profile picture URL.
  const [photoURL, setPhotoURL] = useState<string | null>(null);

  // Stores the name entered in the input field.
  const [fullName, setFullName] = useState('');

  // Stores the phone number entered by the user.
  const [phone, setPhone] = useState('');

  // Controls whether the user can edit their information.
  const [editing, setEditing] = useState(false);

  // Controls the loading indicator.
  const [loading, setLoading] = useState(true);

  // Controls the saving indicator.
  const [saving, setSaving] = useState(false);

  // Controls loading while selecting a profile picture.
  const [pickingImage, setPickingImage] = useState(false);

  // Controls loading while uploading the profile picture.
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Listen for Firebase login changes and load the user's profile.
  useEffect(() => {

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {

      setUser(currentUser);

      if (currentUser) {
        try {

          const userDocument = await getDoc(
            doc(db, 'users', currentUser.uid)
          );

          if (userDocument.exists()) {

            const data = userDocument.data() as UserProfile;

            setProfile(data);

            setFullName(data.fullName || currentUser.displayName || '');

            setPhone(data.phone || '');

            // Load the saved profile picture.
            setPhotoURL(data.photoURL || currentUser.photoURL || null);

          } else {

            setFullName(currentUser.displayName || '');

            setPhotoURL(currentUser.photoURL || null);

            setProfile(null);
          }

        } catch (error) {

          console.log('Profile loading error:', error);

        }

      } else {

        setProfile(null);
        setFullName('');
        setPhone('');
        setPhotoURL(null);

      }

      setLoading(false);

    });

    return unsubscribe;

  }, []);

  // ==========================================
  // UPLOAD PROFILE PHOTO TO CLOUDINARY
  // ==========================================

  const uploadProfilePhoto = async (uri: string): Promise<string> => {

    const uploadUrl =
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

    // Reuse the same multipart upload method used by business photos.
    const response = await FileSystem.uploadAsync(uploadUrl, uri, {

      httpMethod: 'POST',

      uploadType: FileSystem.FileSystemUploadType.MULTIPART,

      fieldName: 'file',

      mimeType: 'image/jpeg',

      parameters: {
        upload_preset: UPLOAD_PRESET,
      },

    });

    // Convert Cloudinary's response into a JavaScript object.
    const result = JSON.parse(response.body);

    // Check whether Cloudinary accepted the upload.
    if (response.status < 200 || response.status >= 300) {

      console.log('Cloudinary upload error:', result);

      throw new Error(
        result.error?.message || 'Profile photo upload failed.'
      );

    }

    // Make sure Cloudinary returned the online image URL.
    if (!result.secure_url) {

      throw new Error('Cloudinary did not return a photo URL.');

    }

    return result.secure_url;

  };

  // ==========================================
  // CHOOSE AND SAVE PROFILE PHOTO
  // ==========================================

  const handleChooseImage = async () => {

    if (!user) {
      Alert.alert('Login required', 'Please sign in again.');
      return;
    }

    const previousPhoto = photoURL;

    try {

      setPickingImage(true);

      // Ask permission to access the phone gallery.
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {

        Alert.alert(
          'Permission required',
          'Please allow photo library access to select a profile picture.'
        );

        return;
      }

      // Open the phone's image gallery.
      const result = await ImagePicker.launchImageLibraryAsync({

        mediaTypes: ['images'],

        allowsEditing: true,

        aspect: [1, 1],

        quality: 0.8,

      });

      // Stop if the user cancels photo selection.
      if (result.canceled || !result.assets?.length) {
        return;
      }

      const selectedImage = result.assets[0].uri;

      // Display the selected picture immediately as a preview.
      setPhotoURL(selectedImage);

      setPickingImage(false);
      setUploadingPhoto(true);

      // Upload the selected picture to Cloudinary.
      const uploadedPhotoURL =
        await uploadProfilePhoto(selectedImage);

      // Save the permanent image URL in the user's Firestore document.
      await setDoc(
        doc(db, 'users', user.uid),
        {
          photoURL: uploadedPhotoURL,
        },
        { merge: true }
      );

      // Also update the Firebase Authentication profile picture.
      try {

        await updateProfile(user, {
          photoURL: uploadedPhotoURL,
        });

      } catch (authError) {

        // Firestore remains the main source for the saved profile picture.
        console.log('Authentication photo update warning:', authError);

      }

      // Display the permanent Cloudinary image URL.
      setPhotoURL(uploadedPhotoURL);

      // Update the local profile information.
      setProfile((previous) => ({
        ...previous,
        photoURL: uploadedPhotoURL,
      }));

      Alert.alert('Success', 'Your profile picture has been updated.');

    } catch (error) {

      console.log('Profile photo error:', error);

      // Restore the previous picture if the upload fails.
      setPhotoURL(previousPhoto);

      Alert.alert(
        'Upload failed',
        error instanceof Error
          ? error.message
          : 'Unable to update your profile picture. Please try again.'
      );

    } finally {

      setPickingImage(false);
      setUploadingPhoto(false);

    }

  };

  // ==========================================
  // SAVE PROFILE DETAILS
  // ==========================================

  const handleSaveProfile = async () => {

    if (!fullName.trim() || !phone.trim()) {

      Alert.alert(
        'Missing information',
        'Please enter your name and phone number.'
      );

      return;
    }

    if (!user) {

      Alert.alert('Error', 'Please sign in again.');

      return;
    }

    try {

      setSaving(true);

      // Save updated details without deleting other profile fields.
      await setDoc(
        doc(db, 'users', user.uid),
        {
          fullName: fullName.trim(),
          phone: phone.trim(),
        },
        { merge: true }
      );

      // Update the Firebase Authentication display name.
      await updateProfile(user, {
        displayName: fullName.trim(),
      });

      // Update the information displayed on this screen.
      setProfile((previous) => ({
        ...previous,
        fullName: fullName.trim(),
        phone: phone.trim(),
      }));

      setEditing(false);

      Alert.alert('Success', 'Your profile has been updated.');

    } catch (error) {

      console.log('Profile update error:', error);

      Alert.alert('Error', 'Unable to update your profile.');

    } finally {

      setSaving(false);

    }

  };

  // ==========================================
  // SIGN OUT
  // ==========================================

  // Your existing logout functionality is preserved.
  const handleSignOut = async () => {

    try {

      await signOut(auth);

      Alert.alert('Success', 'You have signed out.');

    } catch (error) {

      Alert.alert('Error', 'Unable to sign out.');

    }

  };

  // Show loading while retrieving the account.
  if (loading) {

    return (
      <View style={styles.center}>

        <ActivityIndicator size="large" color="#123B2A" />

        <Text>Loading account...</Text>

      </View>
    );

  }

  // Ask the user to sign in if there is no active account.
  if (!user) {

    return (
      <View style={styles.center}>

        <Text>Please sign in to view your account.</Text>

      </View>
    );

  }

  // ==========================================
  // ACCOUNT SCREEN
  // ==========================================

  return (

    <View style={styles.container}>

      <Text style={styles.heading}>My Account</Text>

      {/* Profile picture and camera button */}
      <View style={styles.profileImageContainer}>

        {photoURL ? (

          // Display the uploaded profile picture.
          <Image
            source={{ uri: photoURL }}
            style={styles.profileImage}
          />

        ) : (

          // Display a default icon if no photo exists.
          <View style={styles.profileIcon}>
            <Text style={styles.profileIconText}>👤</Text>
          </View>

        )}

        {/* Camera button opens the phone gallery. */}
        <TouchableOpacity
          style={styles.cameraButton}
          onPress={handleChooseImage}
          disabled={pickingImage || uploadingPhoto}
          activeOpacity={0.8}
        >

          {pickingImage || uploadingPhoto ? (

            <ActivityIndicator color="#FFFFFF" size="small" />

          ) : (

            <Text style={styles.cameraIcon}>📷</Text>

          )}

        </TouchableOpacity>

      </View>

      {/* Helpful photo upload message */}
      <TouchableOpacity
        onPress={handleChooseImage}
        disabled={pickingImage || uploadingPhoto}
      >

        <Text style={styles.changePhotoText}>
          {uploadingPhoto
            ? 'Uploading profile picture...'
            : 'Change Profile Picture'}
        </Text>

      </TouchableOpacity>

      {/* Display the user's name and email */}
      <Text style={styles.name}>
        {profile?.fullName || user.displayName || 'User'}
      </Text>

      <Text style={styles.email}>{user.email}</Text>

      {/* Show editable fields when Edit Profile is selected */}
      {editing ? (

        <View style={styles.detailsCard}>

          <Text style={styles.label}>Full Name</Text>

          <TextInput
            style={styles.input}
            value={fullName}
            onChangeText={setFullName}
            placeholder="Enter your full name"
          />

          <Text style={styles.label}>Phone Number</Text>

          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="Enter your phone number"
            keyboardType="phone-pad"
          />

          <TouchableOpacity
            style={styles.saveButton}
            onPress={handleSaveProfile}
            disabled={saving}
          >

            <Text style={styles.buttonText}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Text>

          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => setEditing(false)}
          >

            <Text style={styles.cancelText}>Cancel</Text>

          </TouchableOpacity>

        </View>

      ) : (

        <View style={styles.detailsCard}>

          <Text style={styles.label}>☎ Phone Number</Text>

          <Text style={styles.value}>
            {profile?.phone || 'Not provided'}
          </Text>

          <View style={styles.separator} />

          <Text style={styles.label}>Account Type</Text>

          <Text style={styles.value}>
            {profile?.role || 'Not provided'}
          </Text>

        </View>

      )}

      {/* Show Edit Profile only when not editing */}
      {!editing && (

        <TouchableOpacity
          style={styles.editButton}
          onPress={() => setEditing(true)}
        >

          <Text style={styles.buttonText}>Edit Profile</Text>

        </TouchableOpacity>

      )}

      {/* Existing Sign Out button */}
      <TouchableOpacity
        style={styles.signOutButton}
        onPress={handleSignOut}
      >

        <Text style={styles.buttonText}>Sign Out</Text>

      </TouchableOpacity>

    </View>

  );

}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
    padding: 20,
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  heading: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 25,
  },

  profileImageContainer: {
    width: 125,
    height: 125,
    alignSelf: 'center',
    marginBottom: 5,
    position: 'relative',
  },

  profileImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: '#159447',
  },

  profileIcon: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#159447',
    justifyContent: 'center',
    alignItems: 'center',
  },

  profileIconText: {
    fontSize: 60,
  },

  cameraButton: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#123B2A',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },

  cameraIcon: {
    fontSize: 19,
  },

  changePhotoText: {
    textAlign: 'center',
    color: '#159447',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 15,
    marginTop: 5,
  },

  name: {
    fontSize: 23,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#123B2A',
  },

  email: {
    fontSize: 15,
    color: '#777',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 25,
  },

  detailsCard: {
    backgroundColor: '#FFFFFF',
    padding: 22,
    borderRadius: 18,
    elevation: 3,
  },

  label: {
    fontSize: 15,
    color: '#777',
    marginBottom: 8,
  },

  value: {
    fontSize: 18,
    fontWeight: '600',
    color: '#222',
    marginBottom: 18,
  },

  separator: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 12,
  },

  input: {
    backgroundColor: '#F5F6FA',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    marginBottom: 20,
  },

  editButton: {
    backgroundColor: '#123B2A',
    padding: 16,
    borderRadius: 12,
    marginTop: 25,
    alignItems: 'center',
  },

  saveButton: {
    backgroundColor: '#159447',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },

  cancelButton: {
    padding: 14,
    alignItems: 'center',
  },

  cancelText: {
    color: '#555555',
    fontSize: 16,
  },

  signOutButton: {
    backgroundColor: '#D71920',
    padding: 16,
    borderRadius: 12,
    marginTop: 20,
    alignItems: 'center',
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },

});