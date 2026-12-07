
import React, { useState } from 'react';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';

import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../services/firebase';

import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';

// Cloudinary account settings.
const CLOUD_NAME = 'zvckk96p';
const UPLOAD_PRESET = 'findaroom_rooms_unsigned';

export default function AddRoomScreen() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [location, setLocation] = useState('Tembisa');
  const [address, setAddress] = useState('');
  const [status, setStatus] = useState<'Available' | 'Occupied'>('Available');

  // Controls the loading indicator.
  const [loading, setLoading] = useState(false);

  // Stores the selected photograph's local URI.
  const [imageUri, setImageUri] = useState<string | null>(null);

  // STEP 1: Select a room photograph.
  const pickRoomImage = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Please allow access to your photo gallery.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        setImageUri(result.assets[0].uri);
      }
    } catch (error) {
      console.log('Photo selection error:', error);

      Alert.alert(
        'Photo error',
        'Could not select the photograph. Please try again.'
      );
    }
  };

  // STEP 2: Upload the photograph to Cloudinary.
  // The function returns the permanent online image URL.
  const uploadRoomImage = async (uri: string): Promise<string> => {
    const uploadUrl =
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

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

    // Check whether Cloudinary accepted the photograph.
    if (response.status < 200 || response.status >= 300) {
      console.log('Cloudinary error:', result);

      throw new Error(
        result.error?.message || 'Cloudinary could not upload the photo.'
      );
    }

    // Make sure Cloudinary returned a valid image URL.
    if (
      !result.secure_url ||
      typeof result.secure_url !== 'string'
    ) {
      throw new Error('Cloudinary did not return a valid image URL.');
    }

    return result.secure_url;
  };

  // STEP 3: Validate the form and post the room.
  const handleAddRoom = async () => {
    if (
      !title.trim() ||
      !description.trim() ||
      !price.trim() ||
      !location.trim()
    ) {
      Alert.alert(
        'Missing information',
        'Please complete all required fields.'
      );
      return;
    }

    // A photograph is now compulsory.
    if (!imageUri) {
      Alert.alert(
        'Room photo required',
        'Please select a photograph of the room before posting.'
      );
      return;
    }

    const rentalPrice = Number(price);

    if (!Number.isFinite(rentalPrice) || rentalPrice <= 0) {
      Alert.alert(
        'Invalid price',
        'Enter a valid monthly rental price.'
      );
      return;
    }

    const currentUser = auth.currentUser;

    if (!currentUser) {
      Alert.alert(
        'Not signed in',
        'Please sign in before posting a room.'
      );
      return;
    }

    try {
      setLoading(true);

      // STEP 4: Upload the selected photograph first.
      const imageUrl = await uploadRoomImage(imageUri);

      // Do not save the room if the image URL is missing.
      if (!imageUrl.trim()) {
        throw new Error('The room photograph was not uploaded successfully.');
      }

      // STEP 5: Save the room and its image URL in Firestore.
      await addDoc(collection(db, 'rooms'), {
        title: title.trim(),
        description: description.trim(),
        price: rentalPrice,
        location: location.trim(),
        address: address.trim(),
        status,

        // Link the room to its landlord.
        ownerId: currentUser.uid,
        landlordName: currentUser.displayName || '',
        landlordEmail: currentUser.email || '',

        // Save the Cloudinary URL for the website and mobile app.
        imageUrl: imageUrl,

        // Record the posting date.
        createdAt: serverTimestamp(),
      });

      Alert.alert(
        'Success',
        'Your room and photograph have been posted successfully!'
      );

      // Clear the form after successful posting.
      setTitle('');
      setDescription('');
      setPrice('');
      setAddress('');
      setLocation('Tembisa');
      setStatus('Available');
      setImageUri(null);

    } catch (error) {
      console.log('Room posting error:', error);

      const errorMessage =
        error instanceof Error
          ? error.message
          : 'Something went wrong while posting your room.';

      Alert.alert('Upload or posting error', errorMessage);

    } finally {
      setLoading(false);
    }
  };

  // STEP 6: Display the room posting form.
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.heading}>Add a New Room</Text>

      <Text style={styles.subtitle}>
        Post your room for tenants to view and contact you.
      </Text>

      {/* Room photograph selection */}
      <Text style={styles.label}>Room Photo *</Text>

      <TouchableOpacity
        style={styles.photoButton}
        onPress={pickRoomImage}
        disabled={loading}
      >
        <Text style={styles.photoButtonText}>
          {imageUri ? 'Change Room Photo' : 'Choose Room Photo'}
        </Text>
      </TouchableOpacity>

      {/* Display the selected photograph. */}
      {imageUri && (
        <Image
          source={{ uri: imageUri }}
          style={styles.photoPreview}
          resizeMode="cover"
        />
      )}

      {/* Room title */}
      <Text style={styles.label}>Room Title *</Text>

      <TextInput
        style={styles.input}
        placeholder="e.g. Affordable Room in Tembisa"
        value={title}
        onChangeText={setTitle}
      />

      {/* Room description */}
      <Text style={styles.label}>Description *</Text>

      <TextInput
        style={[styles.input, styles.textArea]}
        placeholder="Describe the room and its facilities..."
        value={description}
        onChangeText={setDescription}
        multiline
      />

      {/* Monthly rental price */}
      <Text style={styles.label}>Monthly Rent (R) *</Text>

      <TextInput
        style={styles.input}
        placeholder="e.g. 2500"
        value={price}
        onChangeText={setPrice}
        keyboardType="numeric"
      />

      {/* Area selection */}
      <Text style={styles.label}>Location / Area *</Text>

      <View style={styles.locationButtons}>
        {['Tembisa', 'Soweto', 'Alexandra'].map((area) => (
          <TouchableOpacity
            key={area}
            style={[
              styles.areaButton,
              location === area && styles.selectedArea,
            ]}
            onPress={() => setLocation(area)}
            disabled={loading}
          >
            <Text
              style={[
                styles.areaText,
                location === area && styles.selectedAreaText,
              ]}
            >
              {area}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Street address */}
      <Text style={styles.label}>Street Address</Text>

      <TextInput
        style={styles.input}
        placeholder="e.g. Phomolong Street"
        value={address}
        onChangeText={setAddress}
      />

      {/* Room availability */}
      <Text style={styles.label}>Room Status</Text>

      <View style={styles.statusButtons}>
        <TouchableOpacity
          style={[
            styles.statusButton,
            status === 'Available' && styles.selectedArea,
          ]}
          onPress={() => setStatus('Available')}
          disabled={loading}
        >
          <Text
            style={
              status === 'Available'
                ? styles.selectedAreaText
                : styles.areaText
            }
          >
            Available
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.statusButton,
            status === 'Occupied' && styles.selectedArea,
          ]}
          onPress={() => setStatus('Occupied')}
          disabled={loading}
        >
          <Text
            style={
              status === 'Occupied'
                ? styles.selectedAreaText
                : styles.areaText
            }
          >
            Occupied
          </Text>
        </TouchableOpacity>
      </View>

      {/* Post the room */}
      <TouchableOpacity
        style={styles.postButton}
        onPress={handleAddRoom}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.postButtonText}>Post Room</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

// STEP 7: Screen styling.
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
  },

  content: {
    padding: 20,
    paddingBottom: 40,
  },

  heading: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 20,
  },

  subtitle: {
    fontSize: 15,
    color: '#777777',
    marginTop: 8,
    marginBottom: 25,
  },

  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#222222',
    marginBottom: 8,
    marginTop: 12,
  },

  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
  },

  textArea: {
    height: 110,
    textAlignVertical: 'top',
  },

  photoButton: {
    backgroundColor: '#E8F2EC',
    borderWidth: 1,
    borderColor: '#123B2A',
    borderRadius: 10,
    padding: 15,
    alignItems: 'center',
    marginBottom: 15,
  },

  photoButtonText: {
    color: '#123B2A',
    fontSize: 16,
    fontWeight: 'bold',
  },

  photoPreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginBottom: 20,
  },

  locationButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  areaButton: {
    borderWidth: 1,
    borderColor: '#123B2A',
    padding: 12,
    borderRadius: 10,
  },

  selectedArea: {
    backgroundColor: '#123B2A',
  },

  areaText: {
    color: '#123B2A',
    fontWeight: '600',
  },

  selectedAreaText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  statusButtons: {
    flexDirection: 'row',
    gap: 12,
  },

  statusButton: {
    borderWidth: 1,
    borderColor: '#123B2A',
    padding: 14,
    borderRadius: 10,
    flex: 1,
    alignItems: 'center',
  },

  postButton: {
    backgroundColor: '#123B2A',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 30,
  },

  postButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
});
