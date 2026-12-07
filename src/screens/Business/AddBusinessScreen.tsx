import React, { useState } from 'react';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';

import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';

import { auth, db } from '../../services/firebase';

// Your existing Cloudinary configuration.
const CLOUD_NAME = 'zvckk96p';
const UPLOAD_PRESET = 'findaroom_rooms_unsigned';

// Available business categories.
const categories = [
  'Fresh Produce & Groceries',
  'Food & Restaurants',
  'Beauty, Hair & Perfumes',
  'Health & Wellness',
  'Clothing & Fashion',
  'Motor Services',
  'Home Services',
  'Technology',
  'Other Products & Services',
];

// Advertising packages and their prices.
const packages = [
  {
    type: 'Weekly',
    price: 49,
    duration: 7,
    description: 'Advertise for 7 days',
  },
  {
    type: 'Monthly',
    price: 149,
    duration: 30,
    description: 'Advertise for 30 days',
  },
  {
    type: 'Yearly',
    price: 1499,
    duration: 365,
    description: 'Advertise for 365 days',
  },
];

export default function AddBusinessScreen() {
  // Business information.
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');

  // Stores the selected advertising package.
  const [selectedPackage, setSelectedPackage] =
    useState<string | null>(null);

  // Stores the selected photo's local device URI.
  const [imageUri, setImageUri] = useState<string | null>(null);

  // Controls loading while publishing.
  const [loading, setLoading] = useState(false);

  // Controls loading while choosing a photo.
  const [pickingImage, setPickingImage] = useState(false);

  // Clears the form after successful submission.
  const clearForm = () => {
    setBusinessName('');
    setCategory('');
    setDescription('');
    setLocation('');
    setAddress('');
    setPhone('');
    setWhatsapp('');
    setSelectedPackage(null);
    setImageUri(null);
  };

  // ==========================================
  // SELECT BUSINESS PHOTO
  // ==========================================

  const handleChooseImage = async () => {
    try {
      setPickingImage(true);

      // Ask permission to access photos on the device.
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Please allow photo library access to select a business photo.',
        );
        return;
      }

      // Open the phone's image gallery.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      // Do nothing if the user cancels.
      if (result.canceled || !result.assets?.length) {
        return;
      }

      // Save the selected image URI for preview and upload.
      setImageUri(result.assets[0].uri);
    } catch (error) {
      console.log('Choose business photo error:', error);

      Alert.alert(
        'Photo selection failed',
        'We could not open your photo gallery. Please try again.',
      );
    } finally {
      setPickingImage(false);
    }
  };

  // ==========================================
  // UPLOAD PHOTO TO CLOUDINARY
  // ==========================================

  const uploadBusinessPhoto = async (
    uri: string,
  ): Promise<string> => {
    const uploadUrl =
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

    // Upload the selected photo using Expo's legacy FileSystem API.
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
        result.error?.message || 'Cloudinary photo upload failed.',
      );
    }

    if (!result.secure_url) {
      throw new Error('Cloudinary did not return a photo URL.');
    }

    // Return the permanent online image URL.
    return result.secure_url;
  };

  // ==========================================
  // SUBMIT BUSINESS ADVERTISEMENT
  // ==========================================

  const handleAddBusiness = async () => {
    const currentUser = auth.currentUser;

    // Check whether the user is logged in.
    if (!currentUser) {
      Alert.alert('Login required', 'Please log in first.');
      return;
    }

    // Check required business fields.
    if (
      !businessName.trim() ||
      !category ||
      !description.trim() ||
      !location.trim() ||
      !address.trim() ||
      !phone.trim()
    ) {
      Alert.alert(
        'Missing information',
        'Please complete all required fields.',
      );
      return;
    }

    // Package selection is compulsory.
    if (!selectedPackage) {
      Alert.alert(
        'Select an advertising package',
        'Please choose Weekly, Monthly or Yearly before submitting.',
      );
      return;
    }

    // Find the selected package details.
    const packageDetails = packages.find(
      (item) => item.type === selectedPackage,
    );

    if (!packageDetails) {
      Alert.alert('Invalid package', 'Please select a valid package.');
      return;
    }

    // Basic telephone number validation.
    const phonePattern = /^[0-9+\s()-]{7,20}$/;

    if (!phonePattern.test(phone.trim())) {
      Alert.alert(
        'Invalid phone number',
        'Please enter a valid contact number.',
      );
      return;
    }

    // Use the contact number if WhatsApp is not provided.
    const whatsappNumber = whatsapp.trim() || phone.trim();

    if (!phonePattern.test(whatsappNumber)) {
      Alert.alert(
        'Invalid WhatsApp number',
        'Please enter a valid WhatsApp number.',
      );
      return;
    }

    // Prevent duplicate submissions.
    if (loading) {
      return;
    }

    try {
      setLoading(true);

      // Retrieve the user's Firebase profile.
      const userRef = doc(db, 'users', currentUser.uid);
      const userSnapshot = await getDoc(userRef);

      // Only Business Owners can submit advertisements.
      if (
        !userSnapshot.exists() ||
        userSnapshot.data().role !== 'Business Owner'
      ) {
        Alert.alert(
          'Access denied',
          'Only Business Owners can advertise businesses.',
        );
        return;
      }

      // Upload the photo first, if the user selected one.
      let uploadedImageUrl: string | undefined;

      if (imageUri) {
        uploadedImageUrl = await uploadBusinessPhoto(imageUri);
      }

      // Save the advertisement in Firestore.
      // It remains inactive until payment is verified.
      await addDoc(collection(db, 'businesses'), {
        businessName: businessName.trim(),
        category,
        description: description.trim(),
        location: location.trim(),
        address: address.trim(),
        phone: phone.trim(),
        whatsapp: whatsappNumber,
        ownerId: currentUser.uid,

        // Selected advertising package.
        packageType: packageDetails.type,
        packagePrice: packageDetails.price,
        packageDurationDays: packageDetails.duration,

        // New advertisements must remain inactive.
        status: 'Inactive',

        // Advertisements are not sponsored by default.
        isSponsored: false,

        // Payment has not yet been completed or verified.
        paymentStatus: 'Pending',

        // Record when the advertisement was submitted.
        createdAt: serverTimestamp(),

        // Only include imageUrl when a photo was uploaded.
        ...(uploadedImageUrl
          ? { imageUrl: uploadedImageUrl }
          : {}),
      });

      // Clear the form after Firebase confirms the save.
      clearForm();

      Alert.alert(
        'Advertisement Submitted',
        `Your business advertisement has been submitted successfully.\n\n` +
          `Package: ${packageDetails.type}\n` +
          `Price: R${packageDetails.price.toLocaleString('en-ZA')}\n` +
          `Duration: ${packageDetails.duration} days\n\n` +
          `Your advertisement is currently INACTIVE and awaiting payment verification. It will only become active after payment has been successfully verified.`,
      );
    } catch (error) {
      console.log('Add business error:', error);

      Alert.alert(
        'Submission failed',
        error instanceof Error
          ? error.message
          : 'We could not submit your business. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // BUSINESS ADVERTISEMENT FORM
  // ==========================================

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.heading}>
          Advertise Your Business
        </Text>

        <Text style={styles.subtitle}>
          Promote your business and reach customers in your area.
        </Text>

        {/* Business name */}
        <Text style={styles.label}>Business Name *</Text>

        <TextInput
          style={styles.input}
          placeholder="Enter business name"
          value={businessName}
          onChangeText={setBusinessName}
        />

        {/* Business categories */}
        <Text style={styles.label}>Business Category *</Text>

        <View style={styles.categoryContainer}>
          {categories.map((item) => {
            const selected = category === item;

            return (
              <TouchableOpacity
                key={item}
                style={[
                  styles.categoryButton,
                  selected && styles.selectedCategory,
                ]}
                onPress={() => setCategory(item)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.categoryText,
                    selected && styles.selectedCategoryText,
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Business description */}
        <Text style={styles.label}>Business Description *</Text>

        <TextInput
          style={[styles.input, styles.descriptionInput]}
          placeholder="Describe your products or services..."
          value={description}
          onChangeText={setDescription}
          multiline
          textAlignVertical="top"
        />

        {/* ======================================
            BUSINESS PHOTO SECTION
        ====================================== */}

        <Text style={styles.label}>Business Photo</Text>

        <Text style={styles.photoHint}>
          Add a photo of your business, products or services.
        </Text>

        {/* Show the selected photo as a preview. */}
        {imageUri ? (
          <View style={styles.imagePreviewContainer}>
            <Image
              source={{ uri: imageUri }}
              style={styles.imagePreview}
              resizeMode="cover"
            />

            <TouchableOpacity
              style={styles.removePhotoButton}
              onPress={() => setImageUri(null)}
              activeOpacity={0.8}
            >
              <Text style={styles.removePhotoText}>
                Remove Photo
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.photoPlaceholder}>
            <Text style={styles.photoIcon}>📷</Text>
            <Text style={styles.photoPlaceholderText}>
              No business photo selected
            </Text>
          </View>
        )}

        {/* Opens the device photo gallery. */}
        <TouchableOpacity
          style={styles.choosePhotoButton}
          onPress={handleChooseImage}
          disabled={pickingImage || loading}
          activeOpacity={0.8}
        >
          {pickingImage ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.choosePhotoText}>
              {imageUri
                ? 'Change Business Photo'
                : 'Choose Business Photo'}
            </Text>
          )}
        </TouchableOpacity>

        {/* ======================================
            BUSINESS ADVERTISING PACKAGES
        ====================================== */}

        <Text style={styles.packageHeading}>
          Choose Your Advertising Package *
        </Text>

        <Text style={styles.packageSubtitle}>
          Select how long you want your business advertisement
          to appear on Find A Room.
        </Text>

        {packages.map((item) => {
          const selected = selectedPackage === item.type;

          return (
            <TouchableOpacity
              key={item.type}
              style={[
                styles.packageCard,
                selected && styles.selectedPackageCard,
              ]}
              onPress={() => setSelectedPackage(item.type)}
              activeOpacity={0.8}
            >
              <View style={styles.packageTopRow}>
                <View>
                  <Text
                    style={[
                      styles.packageName,
                      selected && styles.selectedPackageText,
                    ]}
                  >
                    {item.type}
                  </Text>

                  <Text style={styles.packageDescription}>
                    {item.description}
                  </Text>
                </View>

                <View style={styles.packagePriceContainer}>
                  <Text
                    style={[
                      styles.packagePrice,
                      selected && styles.selectedPackageText,
                    ]}
                  >
                    R{item.price.toLocaleString('en-ZA')}
                  </Text>

                  <Text style={styles.packageDays}>
                    {item.duration} days
                  </Text>
                </View>
              </View>

              <View style={styles.packageSelectionRow}>
                <View
                  style={[
                    styles.radioCircle,
                    selected && styles.radioCircleSelected,
                  ]}
                >
                  {selected && (
                    <View style={styles.radioInnerCircle} />
                  )}
                </View>

                <Text
                  style={[
                    styles.selectPackageText,
                    selected && styles.selectedPackageText,
                  ]}
                >
                  {selected ? 'Selected package' : 'Select this package'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}

        {/* Business location */}
        <Text style={styles.label}>Area / Location *</Text>

        <TextInput
          style={styles.input}
          placeholder="Example: Tembisa"
          value={location}
          onChangeText={setLocation}
        />

        {/* Full address */}
        <Text style={styles.label}>Business Address *</Text>

        <TextInput
          style={styles.input}
          placeholder="Enter your business address"
          value={address}
          onChangeText={setAddress}
        />

        {/* Contact number */}
        <Text style={styles.label}>Contact Number *</Text>

        <TextInput
          style={styles.input}
          placeholder="Example: 0712345678"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
        />

        {/* WhatsApp number */}
        <Text style={styles.label}>WhatsApp Number</Text>

        <TextInput
          style={styles.input}
          placeholder="Leave blank to use contact number"
          value={whatsapp}
          onChangeText={setWhatsapp}
          keyboardType="phone-pad"
        />

        <Text style={styles.note}>
          * Required fields. Your contact details will be visible to
          customers. A business photo is optional.
        </Text>

        {/* Explain the payment requirement. */}
        <View style={styles.paymentNotice}>
          <Text style={styles.paymentNoticeTitle}>
            Advertisement Payment
          </Text>

          <Text style={styles.paymentNoticeText}>
            Your selected package will be saved with your
            advertisement. Your advertisement will remain inactive
            until payment is completed and verified.
          </Text>

          <Text style={styles.paymentNoticeText}>
            Online payment integration will be added later.
          </Text>
        </View>

        {/* Submit advertisement */}
        <TouchableOpacity
          style={[
            styles.submitButton,
            loading && styles.disabledButton,
          ]}
          onPress={handleAddBusiness}
          disabled={loading || pickingImage}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.submitButtonText}>
              Submit Business Advertisement
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
  },

  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },

  heading: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 8,
  },

  subtitle: {
    fontSize: 14,
    color: '#777777',
    lineHeight: 21,
    marginBottom: 20,
  },

  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333333',
    marginTop: 16,
    marginBottom: 8,
  },

  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 14,
    color: '#333333',
  },

  descriptionInput: {
    height: 110,
    paddingTop: 13,
  },

  categoryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },

  categoryButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },

  selectedCategory: {
    backgroundColor: '#123B2A',
    borderColor: '#123B2A',
  },

  categoryText: {
    fontSize: 12,
    color: '#333333',
  },

  selectedCategoryText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  photoHint: {
    fontSize: 12,
    color: '#777777',
    marginBottom: 10,
  },

  photoPlaceholder: {
    height: 170,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderStyle: 'dashed',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },

  photoIcon: {
    fontSize: 35,
    marginBottom: 8,
  },

  photoPlaceholderText: {
    fontSize: 13,
    color: '#888888',
  },

  imagePreviewContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 8,
  },

  imagePreview: {
    width: '100%',
    height: 190,
    borderRadius: 9,
  },

  removePhotoButton: {
    alignSelf: 'flex-end',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },

  removePhotoText: {
    color: '#C62828',
    fontSize: 13,
    fontWeight: '600',
  },

  choosePhotoButton: {
    backgroundColor: '#123B2A',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },

  choosePhotoText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },

  // Package selection styles.
  packageHeading: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 28,
    marginBottom: 7,
  },

  packageSubtitle: {
    fontSize: 13,
    color: '#777777',
    lineHeight: 20,
    marginBottom: 12,
  },

  packageCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#DDDDDD',
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
  },

  selectedPackageCard: {
    borderColor: '#123B2A',
    backgroundColor: '#EDF5EF',
  },

  packageTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  packageName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333333',
  },

  packageDescription: {
    fontSize: 12,
    color: '#777777',
    marginTop: 5,
  },

  packagePriceContainer: {
    alignItems: 'flex-end',
  },

  packagePrice: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  packageDays: {
    fontSize: 11,
    color: '#777777',
    marginTop: 3,
  },

  packageSelectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },

  radioCircle: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#999999',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 9,
  },

  radioCircleSelected: {
    borderColor: '#123B2A',
  },

  radioInnerCircle: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#123B2A',
  },

  selectPackageText: {
    fontSize: 12,
    color: '#555555',
  },

  selectedPackageText: {
    color: '#123B2A',
    fontWeight: 'bold',
  },

  note: {
    color: '#777777',
    fontSize: 12,
    marginTop: 15,
    lineHeight: 18,
  },

  paymentNotice: {
    backgroundColor: '#FFF8E1',
    borderWidth: 1,
    borderColor: '#F0D98A',
    borderRadius: 10,
    padding: 14,
    marginTop: 20,
  },

  paymentNoticeTitle: {
    color: '#795500',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 6,
  },

  paymentNoticeText: {
    color: '#795500',
    fontSize: 12,
    lineHeight: 19,
    marginBottom: 5,
  },

  submitButton: {
    backgroundColor: '#123B2A',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 25,
  },

  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },

  disabledButton: {
    opacity: 0.6,
  },
});