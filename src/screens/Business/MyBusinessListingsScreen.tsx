
import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
  TextInput,
  Modal,
} from 'react-native';

import {
  collection,
  query,
  where,
  onSnapshot,
  updateDoc,
  deleteDoc,
  doc,
} from 'firebase/firestore';

import { auth, db } from '../../services/firebase';

import type { Business } from '../../types/Business';

// Extend the existing Business type with advertisement package fields.
type BusinessWithPackage = Business & {
  packageType?: string;
  packagePrice?: number;
  packageDurationDays?: number;
  paymentStatus?: string;
};

// The same business categories used by the advertisement form.
const BUSINESS_CATEGORIES = [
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

export default function MyBusinessListingsScreen() {

  // Allows the Business Owner to open the Add Business tab.
  const navigation = useNavigation<any>();

  // Stores advertisements belonging to the signed-in Business Owner.
  const [businesses, setBusinesses] =
    useState<BusinessWithPackage[]>([]);

  // Controls the loading indicator.
  const [loading, setLoading] = useState(true);

  // Stores the advertisement currently being edited.
  const [selectedBusiness, setSelectedBusiness] =
    useState<BusinessWithPackage | null>(null);

  // Controls the edit window.
  const [editModalVisible, setEditModalVisible] = useState(false);

  // Stores the edited business information.
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');

  // Controls the save button.
  const [saving, setSaving] = useState(false);

  // Load only advertisements belonging to the logged-in owner.
  useEffect(() => {

    const currentUser = auth.currentUser;

    if (!currentUser) {
      setBusinesses([]);
      setLoading(false);
      return;
    }

    const businessesQuery = query(
      collection(db, 'businesses'),
      where('ownerId', '==', currentUser.uid)
    );

    const unsubscribe = onSnapshot(
      businessesQuery,

      (snapshot) => {

        const userBusinesses: BusinessWithPackage[] =
          snapshot.docs.map((businessDoc) => ({
            id: businessDoc.id,
            ...businessDoc.data(),
          }) as BusinessWithPackage);

        // Display the newest advertisements first.
        userBusinesses.sort((a, b) => {
          const dateA = a.createdAt?.toMillis?.() ?? 0;
          const dateB = b.createdAt?.toMillis?.() ?? 0;

          return dateB - dateA;
        });

        setBusinesses(userBusinesses);
        setLoading(false);
      },

      (error) => {
        console.log('My business listings error:', error);

        Alert.alert(
          'Error',
          'Unable to load your business advertisements.'
        );

        setLoading(false);
      }
    );

    // Stop listening when the screen is removed.
    return unsubscribe;

  }, []);

  // Count all advertisements.
  const totalBusinesses = businesses.length;

  // Count active advertisements.
  const activeBusinesses = businesses.filter(
    (business) => business.status === 'Active'
  ).length;

  // Count inactive advertisements.
  const inactiveBusinesses = businesses.filter(
    (business) => business.status === 'Inactive'
  ).length;

  // Count sponsored advertisements.
  const sponsoredCount = businesses.filter(
    (business) => business.isSponsored === true
  ).length;

  // Open the edit window and load the selected advertisement.
  const openEditModal = (business: BusinessWithPackage) => {

    setSelectedBusiness(business);

    setBusinessName(business.businessName || '');
    setCategory(business.category || '');
    setDescription(business.description || '');
    setLocation(business.location || '');
    setAddress(business.address || '');
    setPhone(business.phone || '');
    setWhatsapp(business.whatsapp || '');

    setEditModalVisible(true);
  };

  // Save changes to the selected advertisement.
  const handleUpdateBusiness = async () => {

    if (!selectedBusiness) {
      return;
    }

    if (
      !businessName.trim() ||
      !category.trim() ||
      !description.trim() ||
      !location.trim() ||
      !address.trim() ||
      !phone.trim()
    ) {
      Alert.alert(
        'Missing information',
        'Please complete all required fields.'
      );
      return;
    }

    try {

      setSaving(true);

      await updateDoc(
        doc(db, 'businesses', selectedBusiness.id),
        {
          businessName: businessName.trim(),
          category,
          description: description.trim(),
          location: location.trim(),
          address: address.trim(),
          phone: phone.trim(),
          whatsapp: whatsapp.trim(),
        }
      );

      Alert.alert(
        'Success',
        'Your business advertisement has been updated.'
      );

      setEditModalVisible(false);
      setSelectedBusiness(null);

    } catch (error) {

      console.log('Update business error:', error);

      Alert.alert(
        'Error',
        'Unable to update your business advertisement.'
      );

    } finally {
      setSaving(false);
    }
  };

  // Owners may deactivate an active advertisement, but cannot activate one.
  // Activation will be handled by the trusted payment backend after verification.
  const toggleBusinessStatus = (business: BusinessWithPackage) => {

    // Block attempts to activate an inactive advertisement from this screen.
    if (business.status !== 'Active') {
      Alert.alert(
        'Payment required',
        'Your advertisement must have a verified successful payment before it can become active.'
      );
      return;
    }

    Alert.alert(
      'Deactivate advertisement',
      'Are you sure you want to deactivate this advertisement?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Deactivate',
          onPress: async () => {
            try {
              await updateDoc(
                doc(db, 'businesses', business.id),
                {
                  status: 'Inactive',
                }
              );

              Alert.alert(
                'Success',
                'Your advertisement has been deactivated.'
              );
            } catch (error) {
              console.log('Status update error:', error);

              Alert.alert(
                'Error',
                'Unable to deactivate this advertisement.'
              );
            }
          },
        },
      ]
    );
  };

  // Delete an advertisement.
  const handleDeleteBusiness = (business: BusinessWithPackage) => {

    Alert.alert(
      'Delete advertisement',
      `Are you sure you want to delete ${business.businessName}?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {

            try {

              await deleteDoc(
                doc(db, 'businesses', business.id)
              );

              Alert.alert(
                'Deleted',
                'Your advertisement has been deleted.'
              );

            } catch (error) {

              console.log('Delete business error:', error);

              Alert.alert(
                'Error',
                'Unable to delete this advertisement.'
              );

            }
          },
        },
      ]
    );
  };

  // Show a loading indicator while Firebase loads the advertisements.
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color="#123B2A"
        />

        <Text style={styles.loadingText}>
          Loading your business advertisements...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >

        {/* Dashboard heading */}
        <Text style={styles.heading}>
          My Business Listings
        </Text>

        <Text style={styles.subtitle}>
          Manage your business advertisements in one place.
        </Text>

        {/* Button to create a new business advertisement */}
        <TouchableOpacity
          style={styles.addBusinessButton}
          onPress={() => navigation.navigate('AddBusiness')}
          activeOpacity={0.8}
        >
          <Text style={styles.addBusinessButtonText}>
            + Advertise New Business
          </Text>
        </TouchableOpacity>

        {/* Dashboard statistics */}
        <View style={styles.statisticsContainer}>

          <View style={styles.statCard}>
            <Text style={styles.statNumber}>
              {totalBusinesses}
            </Text>

            <Text style={styles.statLabel}>
              Total Businesses
            </Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statNumber, styles.activeNumber]}>
              {activeBusinesses}
            </Text>

            <Text style={styles.statLabel}>
              Active Ads
            </Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statNumber, styles.inactiveNumber]}>
              {inactiveBusinesses}
            </Text>

            <Text style={styles.statLabel}>
              Inactive Ads
            </Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statNumber, styles.sponsoredNumber]}>
              {sponsoredCount}
            </Text>

            <Text style={styles.statLabel}>
              Sponsored Ads
            </Text>
          </View>

        </View>

        {/* Advertisement list heading */}
        <Text style={styles.sectionHeading}>
          Your Advertisements
        </Text>

        {businesses.length === 0 ? (

          <View style={styles.emptyContainer}>

            <Text style={styles.emptyTitle}>
              No advertisements yet
            </Text>

            <Text style={styles.emptyText}>
              You have not advertised a business yet.
              Start by adding your first business.
            </Text>

            <TouchableOpacity
              style={styles.emptyButton}
              onPress={() => navigation.navigate('AddBusiness')}
            >
              <Text style={styles.emptyButtonText}>
                Add Your First Business
              </Text>
            </TouchableOpacity>

          </View>

        ) : (

          businesses.map((business) => (

            <View
              key={business.id}
              style={styles.businessCard}
            >

              {/* Business photograph */}
              {business.imageUrl ? (

                <Image
                  source={{ uri: business.imageUrl }}
                  style={styles.businessImage}
                  resizeMode="cover"
                />

              ) : (

                <View style={styles.imagePlaceholder}>
                  <Text style={styles.placeholderText}>
                    No Business Photo
                  </Text>
                </View>

              )}

              <View style={styles.businessContent}>

                <View style={styles.businessTitleRow}>

                  <Text style={styles.businessName}>
                    {business.businessName}
                  </Text>

                  <View
                    style={[
                      styles.statusBadge,
                      business.status === 'Active'
                        ? styles.activeBadge
                        : styles.inactiveBadge,
                    ]}
                  >
                    <Text style={styles.statusText}>
                      {business.status || 'Inactive'}
                    </Text>
                  </View>

                </View>

                <Text style={styles.category}>
                  {business.category}
                </Text>

                {/* Display the package saved by AddBusinessScreen. */}
                <Text style={styles.detail}>
                  Package: {business.packageType || 'Not selected'}
                </Text>

                {/* Display the selected package price. */}
                <Text style={styles.detail}>
                  Package Price: {
                    typeof business.packagePrice === 'number'
                      ? `R${business.packagePrice.toLocaleString('en-ZA')}`
                      : 'Not available'
                  }
                </Text>

                {/* Display the package duration. */}
                <Text style={styles.detail}>
                  Package Duration: {
                    typeof business.packageDurationDays === 'number'
                      ? `${business.packageDurationDays} days`
                      : 'Not available'
                  }
                </Text>

                {/* Display payment status. */}
                <Text style={styles.detail}>
                  Payment Status: {business.paymentStatus || 'Not recorded'}
                </Text>

                <Text style={styles.description}>
                  {business.description}
                </Text>

                <Text style={styles.detail}>
                  Location: {business.location}
                </Text>

                <Text style={styles.detail}>
                  Address: {business.address}
                </Text>

                <Text style={styles.detail}>
                  Phone: {business.phone}
                </Text>

                {business.whatsapp ? (
                  <Text style={styles.detail}>
                    WhatsApp: {business.whatsapp}
                  </Text>
                ) : null}

                {business.isSponsored ? (
                  <View style={styles.sponsoredBadge}>
                    <Text style={styles.sponsoredText}>
                      Sponsored Advertisement
                    </Text>
                  </View>
                ) : null}

                {/* Advertisement management buttons */}
                <View style={styles.actionButtons}>

                  {/* Owners can edit their business information. */}
                  <TouchableOpacity
                    style={styles.editButton}
                    onPress={() => openEditModal(business)}
                  >
                    <Text style={styles.buttonText}>
                      Edit Advertisement
                    </Text>
                  </TouchableOpacity>

                  {/* Only active advertisements can be deactivated here. */}
                  {business.status === 'Active' ? (
                    <TouchableOpacity
                      style={styles.statusButton}
                      onPress={() => toggleBusinessStatus(business)}
                    >
                      <Text style={styles.buttonText}>
                        Deactivate Advertisement
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.paymentNotice}>
                      Advertisement inactive. Payment verification is required for activation.
                    </Text>
                  )}

                  {/* Owners can delete their advertisements. */}
                  <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={() => handleDeleteBusiness(business)}
                  >
                    <Text style={styles.buttonText}>
                      Delete
                    </Text>
                  </TouchableOpacity>

                </View>

              </View>

            </View>

          ))

        )}

      </ScrollView>

      {/* Edit advertisement modal */}
      <Modal
        visible={editModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setEditModalVisible(false)}
      >

        <View style={styles.modalBackground}>

          <View style={styles.modalContainer}>

            <ScrollView
              showsVerticalScrollIndicator={false}
            >

              <Text style={styles.modalHeading}>
                Edit Advertisement
              </Text>

              <Text style={styles.modalSubtitle}>
                Update your business information below.
              </Text>

              <Text style={styles.label}>
                Business Name
              </Text>

              <TextInput
                style={styles.input}
                value={businessName}
                onChangeText={setBusinessName}
                placeholder="Enter business name"
              />

              <Text style={styles.label}>
                Business Category
              </Text>

              {BUSINESS_CATEGORIES.map((item) => (

                <TouchableOpacity
                  key={item}
                  style={[
                    styles.categoryOption,
                    category === item && styles.selectedCategory,
                  ]}
                  onPress={() => setCategory(item)}
                >
                  <Text
                    style={[
                      styles.categoryOptionText,
                      category === item && styles.selectedCategoryText,
                    ]}
                  >
                    {item}
                  </Text>
                </TouchableOpacity>

              ))}

              <Text style={styles.label}>
                Description
              </Text>

              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                placeholder="Describe your business"
                multiline
              />

              <Text style={styles.label}>
                Location
              </Text>

              <TextInput
                style={styles.input}
                value={location}
                onChangeText={setLocation}
                placeholder="Enter town or area"
              />

              <Text style={styles.label}>
                Physical Address
              </Text>

              <TextInput
                style={styles.input}
                value={address}
                onChangeText={setAddress}
                placeholder="Enter physical address"
              />

              <Text style={styles.label}>
                Phone Number
              </Text>

              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={setPhone}
                placeholder="Enter phone number"
                keyboardType="phone-pad"
              />

              <Text style={styles.label}>
                WhatsApp Number
              </Text>

              <TextInput
                style={styles.input}
                value={whatsapp}
                onChangeText={setWhatsapp}
                placeholder="Enter WhatsApp number"
                keyboardType="phone-pad"
              />

              <TouchableOpacity
                style={styles.saveButton}
                onPress={handleUpdateBusiness}
                disabled={saving}
              >
                {saving ? (

                  <ActivityIndicator color="#FFFFFF" />

                ) : (

                  <Text style={styles.buttonText}>
                    Save Changes
                  </Text>

                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={styles.cancelText}>
                  Cancel
                </Text>
              </TouchableOpacity>

            </ScrollView>

          </View>

        </View>

      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#F5F7F5',
  },

  scrollContent: {
    padding: 18,
    paddingBottom: 35,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F7F5',
  },

  loadingText: {
    marginTop: 12,
    color: '#555555',
    fontSize: 14,
  },

  heading: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 7,
  },

  subtitle: {
    fontSize: 14,
    color: '#666666',
    marginBottom: 18,
  },

  addBusinessButton: {
    backgroundColor: '#123B2A',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 22,
  },

  addBusinessButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },

  statisticsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 22,
  },

  statCard: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    elevation: 2,
  },

  statNumber: {
    fontSize: 27,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  activeNumber: {
    color: '#16834A',
  },

  inactiveNumber: {
    color: '#C62828',
  },

  sponsoredNumber: {
    color: '#B7791F',
  },

  statLabel: {
    color: '#666666',
    fontSize: 13,
    marginTop: 5,
    textAlign: 'center',
  },

  sectionHeading: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 15,
  },

  emptyContainer: {
    backgroundColor: '#FFFFFF',
    padding: 25,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 2,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 10,
  },

  emptyText: {
    fontSize: 14,
    color: '#666666',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 18,
  },

  emptyButton: {
    backgroundColor: '#123B2A',
    padding: 13,
    borderRadius: 9,
  },

  emptyButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  businessCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 18,
    overflow: 'hidden',
    elevation: 3,
  },

  businessImage: {
    width: '100%',
    height: 190,
    backgroundColor: '#EEEEEE',
  },

  imagePlaceholder: {
    width: '100%',
    height: 150,
    backgroundColor: '#E6EAE7',
    justifyContent: 'center',
    alignItems: 'center',
  },

  placeholderText: {
    color: '#777777',
    fontSize: 14,
  },

  businessContent: {
    padding: 15,
  },

  businessTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },

  businessName: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#123B2A',
    flex: 1,
  },

  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },

  activeBadge: {
    backgroundColor: '#E2F4E8',
  },

  inactiveBadge: {
    backgroundColor: '#FCE8E8',
  },

  statusText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#333333',
  },

  category: {
    fontSize: 14,
    color: '#26734D',
    fontWeight: '600',
    marginTop: 7,
    marginBottom: 8,
  },

  description: {
    fontSize: 14,
    color: '#555555',
    lineHeight: 21,
    marginBottom: 10,
  },

  detail: {
    fontSize: 13,
    color: '#555555',
    marginBottom: 6,
  },

  sponsoredBadge: {
    backgroundColor: '#FFF3D6',
    padding: 8,
    borderRadius: 7,
    alignSelf: 'flex-start',
    marginTop: 8,
  },

  sponsoredText: {
    color: '#8A5A00',
    fontSize: 12,
    fontWeight: 'bold',
  },

  actionButtons: {
    marginTop: 15,
    gap: 9,
  },

  editButton: {
    backgroundColor: '#123B2A',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
  },

  statusButton: {
    backgroundColor: '#16834A',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
  },

  paymentNotice: {
    backgroundColor: '#FFF3D6',
    color: '#8A5A00',
    padding: 12,
    borderRadius: 9,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
  },

  deleteButton: {
    backgroundColor: '#C62828',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },

  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 15,
  },

  modalContainer: {
    backgroundColor: '#F5F7F5',
    borderRadius: 15,
    padding: 18,
    maxHeight: '90%',
  },

  modalHeading: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 25,
  },

  modalSubtitle: {
    color: '#777777',
    marginTop: 8,
    marginBottom: 15,
  },

  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#222222',
    marginTop: 15,
    marginBottom: 8,
  },

  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 10,
    padding: 13,
    fontSize: 15,
  },

  textArea: {
    height: 110,
    textAlignVertical: 'top',
  },

  categoryOption: {
    padding: 13,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#DDDDDD',
    backgroundColor: '#FFFFFF',
    marginBottom: 7,
  },

  selectedCategory: {
    backgroundColor: '#123B2A',
    borderColor: '#123B2A',
  },

  categoryOptionText: {
    color: '#333333',
  },

  selectedCategoryText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  saveButton: {
    backgroundColor: '#123B2A',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 25,
  },

  cancelButton: {
    padding: 15,
    alignItems: 'center',
    marginBottom: 35,
  },

  cancelText: {
    color: '#C62828',
    fontWeight: 'bold',
    fontSize: 16,
  },

});