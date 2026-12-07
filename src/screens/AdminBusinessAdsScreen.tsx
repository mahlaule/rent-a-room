
import React, { useEffect, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';

import { Ionicons } from '@expo/vector-icons';

import { auth, db } from '../services/firebase';

// --------------------------------------------------
// BUSINESS ADVERTISEMENT TYPE
// --------------------------------------------------

type BusinessAdvertisement = {
  id: string;
  businessName: string;
  category: string;
  description: string;
  location: string;
  address: string;
  phone: string;
  whatsapp: string;
  ownerId: string;
  imageUrl?: string;
  status: string;
  paymentStatus: string;
  packageType?: string;
  packagePrice?: number;
  packageDurationDays?: number;
  isSponsored?: boolean;
};

type FilterType = 'All' | 'Pending' | 'Successful' | 'Failed';

type AdminAction = 'verify' | 'deactivate' | 'reactivate';

// --------------------------------------------------
// ADMIN BUSINESS ADVERTISEMENT SCREEN
// --------------------------------------------------

export default function AdminBusinessAdsScreen() {
  // Stores all advertisements loaded from Firestore.
  const [businesses, setBusinesses] = useState<BusinessAdvertisement[]>([]);

  // Controls the loading indicator.
  const [loading, setLoading] = useState(true);

  // Stores search text.
  const [searchText, setSearchText] = useState('');

  // Stores the selected payment filter.
  const [selectedFilter, setSelectedFilter] = useState<FilterType>('All');

  // Stores Firebase error messages.
  const [errorMessage, setErrorMessage] = useState('');

  // Controls the administrator action modal.
  const [actionModalVisible, setActionModalVisible] = useState(false);

  // Stores the advertisement selected by the administrator.
  const [selectedBusiness, setSelectedBusiness] =
    useState<BusinessAdvertisement | null>(null);

  // Stores the action selected by the administrator.
  const [actionType, setActionType] = useState<AdminAction | null>(null);

  // Stores the bank transaction reference.
  const [paymentReference, setPaymentReference] = useState('');

  // Stores the reason for the administrator's action.
  const [adminReason, setAdminReason] = useState('');

  // Prevents multiple submissions.
  const [savingAction, setSavingAction] = useState(false);

  // --------------------------------------------------
  // 1. LOAD BUSINESS ADVERTISEMENTS FROM FIRESTORE
  // --------------------------------------------------

  useEffect(() => {
    const businessesRef = collection(db, 'businesses');

    // Listen for real-time changes in the businesses collection.
    const unsubscribe = onSnapshot(
      businessesRef,
      (snapshot) => {
        const businessList: BusinessAdvertisement[] =
          snapshot.docs.map((businessDoc) => ({
            id: businessDoc.id,
            ...businessDoc.data(),
          })) as BusinessAdvertisement[];

        // Display newest records first.
        businessList.sort((a, b) => b.id.localeCompare(a.id));

        setBusinesses(businessList);
        setErrorMessage('');
        setLoading(false);
      },
      (error) => {
        console.log('Admin business loading error:', error);

        setErrorMessage(
          'Unable to load advertisements. Please check Firebase permissions.'
        );

        setLoading(false);
      }
    );

    // Stop listening when the screen is removed.
    return () => unsubscribe();
  }, []);

  // --------------------------------------------------
  // 2. CALCULATE ADVERTISEMENT STATISTICS
  // --------------------------------------------------

  const totalCount = businesses.length;

  const activeCount = businesses.filter(
    (business) => business.status === 'Active'
  ).length;

  const inactiveCount = businesses.filter(
    (business) => business.status === 'Inactive'
  ).length;

  const pendingCount = businesses.filter(
    (business) => business.paymentStatus === 'Pending'
  ).length;

  const successfulCount = businesses.filter(
    (business) => business.paymentStatus === 'Successful'
  ).length;

  // --------------------------------------------------
  // 3. SEARCH AND FILTER ADVERTISEMENTS
  // --------------------------------------------------

  const filteredBusinesses = useMemo(() => {
    const search = searchText.trim().toLowerCase();

    return businesses.filter((business) => {
      const matchesSearch =
        (business.businessName || '').toLowerCase().includes(search) ||
        (business.category || '').toLowerCase().includes(search) ||
        (business.location || '').toLowerCase().includes(search) ||
        (business.ownerId || '').toLowerCase().includes(search);

      const matchesPayment =
        selectedFilter === 'All' ||
        business.paymentStatus === selectedFilter;

      return matchesSearch && matchesPayment;
    });
  }, [businesses, searchText, selectedFilter]);

  // --------------------------------------------------
  // 4. PAYMENT STATUS COLOURS
  // --------------------------------------------------

  const getPaymentColor = (status: string) => {
    if (status === 'Successful') {
      return '#DDF3E5';
    }

    if (status === 'Failed') {
      return '#FCE1E1';
    }

    return '#FFF0CC';
  };

  const getPaymentTextColor = (status: string) => {
    if (status === 'Successful') {
      return '#16733D';
    }

    if (status === 'Failed') {
      return '#B42318';
    }

    return '#946200';
  };

  // --------------------------------------------------
  // 5. VIEW BUSINESS DETAILS
  // --------------------------------------------------

  const viewBusinessDetails = (business: BusinessAdvertisement) => {
    Alert.alert(
      business.businessName || 'Business details',
      `Category: ${business.category || 'Not specified'}\n\n` +
        `Description: ${business.description || 'Not provided'}\n\n` +
        `Location: ${business.location || 'Not provided'}\n\n` +
        `Address: ${business.address || 'Not provided'}\n\n` +
        `Phone: ${business.phone || 'Not provided'}\n\n` +
        `WhatsApp: ${business.whatsapp || 'Not provided'}\n\n` +
        `Owner ID: ${business.ownerId || 'Not available'}`
    );
  };

  // --------------------------------------------------
  // 6. OPEN ADMINISTRATOR ACTION MODAL
  // --------------------------------------------------

  const openAdminAction = (
    business: BusinessAdvertisement,
    action: AdminAction
  ) => {
    setSelectedBusiness(business);
    setActionType(action);
    setPaymentReference('');
    setAdminReason('');
    setActionModalVisible(true);
  };

  // --------------------------------------------------
  // 7. SAVE ADMINISTRATOR ACTION
  // --------------------------------------------------

  const saveAdminAction = async () => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      Alert.alert('Login required', 'Please log in again.');
      return;
    }

    if (!selectedBusiness || !actionType) {
      return;
    }

    if (actionType === 'verify' && paymentReference.trim().length < 3) {
      Alert.alert(
        'Payment reference required',
        'Enter the bank transaction reference.'
      );
      return;
    }

    if (adminReason.trim().length < 3 || adminReason.trim().length > 200) {
      Alert.alert(
        'Reason required',
        'Enter a reason containing between 3 and 200 characters.'
      );
      return;
    }

    // Only inactive advertisements with pending payment can be verified.
    if (
      actionType === 'verify' &&
      !(
        selectedBusiness.status === 'Inactive' &&
        selectedBusiness.paymentStatus === 'Pending'
      )
    ) {
      Alert.alert(
        'Cannot verify',
        'Only inactive advertisements with pending payment can be verified.'
      );
      return;
    }

    // Only active advertisements with successful payment can be deactivated.
    if (
      actionType === 'deactivate' &&
      !(
        selectedBusiness.status === 'Active' &&
        selectedBusiness.paymentStatus === 'Successful'
      )
    ) {
      Alert.alert(
        'Cannot deactivate',
        'Only active advertisements with successful payment can be deactivated.'
      );
      return;
    }

    // Only inactive advertisements with successful payment can be reactivated.
    if (
      actionType === 'reactivate' &&
      !(
        selectedBusiness.status === 'Inactive' &&
        selectedBusiness.paymentStatus === 'Successful'
      )
    ) {
      Alert.alert(
        'Cannot reactivate',
        'Only inactive advertisements with successful payment can be reactivated.'
      );
      return;
    }

    // Never verify payment without checking the actual payment first.
    if (actionType === 'verify') {
      Alert.alert(
        'Confirm payment verification',
        'Have you checked your bank statement or payment confirmation and confirmed that the money was received?',
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Yes, continue',
            onPress: () => performAdminUpdate(),
          },
        ]
      );
    } else {
      Alert.alert(
        'Confirm administrator action',
        actionType === 'deactivate'
          ? 'Are you sure you want to deactivate this advertisement?'
          : 'Are you sure you want to reactivate this advertisement?',
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Confirm',
            onPress: () => performAdminUpdate(),
          },
        ]
      );
    }
  };

  // --------------------------------------------------
  // 8. PERFORM FIRESTORE UPDATE
  // --------------------------------------------------

  const performAdminUpdate = async () => {
    const currentUser = auth.currentUser;

    if (!currentUser || !selectedBusiness || !actionType) {
      return;
    }

    try {
      setSavingAction(true);

      const businessRef = doc(
        db,
        'businesses',
        selectedBusiness.id
      );

      // These fields record who performed the action and why.
      const adminFields = {
        adminActionBy: currentUser.uid,
        adminActionAt: serverTimestamp(),
        adminActionReason: adminReason.trim(),
      };

      if (actionType === 'verify') {
        // This action is only allowed after actual payment verification.
        await updateDoc(businessRef, {
          paymentStatus: 'Successful',
          status: 'Active',
          paymentReference: paymentReference.trim(),
          paymentVerifiedBy: currentUser.uid,
          paymentVerifiedAt: serverTimestamp(),
          adminAction: 'Payment verified and activated',
          ...adminFields,
        });
      }

      if (actionType === 'deactivate') {
        await updateDoc(businessRef, {
          status: 'Inactive',
          adminAction: 'Advertisement deactivated',
          ...adminFields,
        });
      }

      if (actionType === 'reactivate') {
        await updateDoc(businessRef, {
          status: 'Active',
          adminAction: 'Advertisement reactivated',
          ...adminFields,
        });
      }

      setActionModalVisible(false);
      setSelectedBusiness(null);
      setActionType(null);
      setPaymentReference('');
      setAdminReason('');

      Alert.alert(
        'Successful',
        'The advertisement has been updated.'
      );
    } catch (error) {
      console.log('Administrator action error:', error);

      Alert.alert(
        'Update failed',
        'Firebase rejected this action. Check that your account has the Admin role and that the advertisement has valid package information.'
      );
    } finally {
      setSavingAction(false);
    }
  };

  // --------------------------------------------------
  // 9. DISPLAY ONE ADVERTISEMENT
  // --------------------------------------------------

  const renderBusiness = ({
    item,
  }: {
    item: BusinessAdvertisement;
  }) => (
    <View style={styles.businessCard}>
      {/* Business photo */}
      {item.imageUrl ? (
        <Image
          source={{ uri: item.imageUrl }}
          style={styles.businessImage}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Ionicons
            name="business-outline"
            size={35}
            color="#123B2A"
          />
          <Text style={styles.placeholderText}>
            No business photo
          </Text>
        </View>
      )}

      <View style={styles.businessContent}>
        <Text style={styles.businessName}>
          {item.businessName || 'Unnamed Business'}
        </Text>

        <Text style={styles.category}>
          {item.category || 'No category'}
        </Text>

        {/* Location */}
        <View style={styles.detailRow}>
          <Ionicons
            name="location-outline"
            size={16}
            color="#777777"
          />
          <Text style={styles.detailText}>
            {item.location || 'Location unavailable'}
          </Text>
        </View>

        {/* Owner ID */}
        <Text style={styles.detailText}>
          Owner ID: {item.ownerId || 'Unavailable'}
        </Text>

        {/* Package information */}
        <View style={styles.packageBox}>
          <Text style={styles.packageText}>
            Package: {item.packageType || 'Not specified'}
          </Text>

          <Text style={styles.packageText}>
            Package Price: R
            {(item.packagePrice || 0).toLocaleString('en-ZA')}
          </Text>

          <Text style={styles.packageText}>
            Duration: {item.packageDurationDays || 0} days
          </Text>
        </View>

        {/* Advertisement status */}
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>
            Advertisement:
          </Text>

          <View
            style={[
              styles.statusBadge,
              item.status === 'Active'
                ? styles.activeBadge
                : styles.inactiveBadge,
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                item.status === 'Active'
                  ? styles.activeText
                  : styles.inactiveText,
              ]}
            >
              {item.status || 'Unknown'}
            </Text>
          </View>
        </View>

        {/* Payment status */}
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>
            Payment:
          </Text>

          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: getPaymentColor(
                  item.paymentStatus
                ),
              },
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                {
                  color: getPaymentTextColor(
                    item.paymentStatus
                  ),
                },
              ]}
            >
              {item.paymentStatus || 'Unknown'}
            </Text>
          </View>
        </View>

        {/* Warning for pending payment */}
        {item.paymentStatus === 'Pending' && (
          <View style={styles.warningBox}>
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color="#946200"
            />
            <Text style={styles.warningText}>
              Payment has not been verified. Do not activate this advertisement until payment is confirmed.
            </Text>
          </View>
        )}

        {/* Information for paid but inactive advertisements */}
        {item.paymentStatus === 'Successful' &&
          item.status !== 'Active' && (
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                Payment is marked successful. This advertisement is inactive.
              </Text>
            </View>
          )}

        {/* View business details */}
        <TouchableOpacity
          style={styles.detailsButton}
          onPress={() => viewBusinessDetails(item)}
        >
          <Text style={styles.detailsButtonText}>
            View Business Details
          </Text>
        </TouchableOpacity>

        {/* Verify and activate */}
        {item.status === 'Inactive' &&
          item.paymentStatus === 'Pending' && (
            <TouchableOpacity
              style={styles.verifyButton}
              onPress={() => openAdminAction(item, 'verify')}
            >
              <Text style={styles.actionButtonText}>
                Verify Payment & Activate
              </Text>
            </TouchableOpacity>
          )}

        {/* Deactivate paid and active advertisements */}
        {item.status === 'Active' &&
          item.paymentStatus === 'Successful' && (
            <TouchableOpacity
              style={styles.deactivateButton}
              onPress={() => openAdminAction(item, 'deactivate')}
            >
              <Text style={styles.actionButtonText}>
                Deactivate Advertisement
              </Text>
            </TouchableOpacity>
          )}

        {/* Reactivate paid and inactive advertisements */}
        {item.status === 'Inactive' &&
          item.paymentStatus === 'Successful' && (
            <TouchableOpacity
              style={styles.verifyButton}
              onPress={() => openAdminAction(item, 'reactivate')}
            >
              <Text style={styles.actionButtonText}>
                Reactivate Advertisement
              </Text>
            </TouchableOpacity>
          )}
      </View>
    </View>
  );

  // --------------------------------------------------
  // 10. LOADING SCREEN
  // --------------------------------------------------

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator
          size="large"
          color="#123B2A"
        />
        <Text style={styles.loadingText}>
          Loading business advertisements...
        </Text>
      </SafeAreaView>
    );
  }

  // --------------------------------------------------
  // 11. MAIN SCREEN
  // --------------------------------------------------

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={filteredBusinesses}
        keyExtractor={(item) => item.id}
        renderItem={renderBusiness}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View>
            <Text style={styles.heading}>
              Business Advertisement Management
            </Text>

            <Text style={styles.subtitle}>
              Review business advertisements and monitor payment records.
            </Text>

            {/* Statistics */}
            <View style={styles.statisticsContainer}>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {totalCount}
                </Text>
                <Text style={styles.statLabel}>
                  Total
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {activeCount}
                </Text>
                <Text style={styles.statLabel}>
                  Active
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {inactiveCount}
                </Text>
                <Text style={styles.statLabel}>
                  Inactive
                </Text>
              </View>
            </View>

            {/* Payment statistics */}
            <View style={styles.paymentStatistics}>
              <Text style={styles.paymentStatText}>
                Pending payments: {pendingCount}
              </Text>

              <Text style={styles.paymentStatText}>
                Successful payments: {successfulCount}
              </Text>
            </View>

            {/* Search */}
            <TextInput
              style={styles.searchInput}
              placeholder="Search business, category, location or owner ID..."
              value={searchText}
              onChangeText={setSearchText}
            />

            {/* Payment filters */}
            <Text style={styles.filterHeading}>
              Filter by payment status
            </Text>

            <View style={styles.filterContainer}>
              {(
                ['All', 'Pending', 'Successful', 'Failed'] as FilterType[]
              ).map((filter) => (
                <TouchableOpacity
                  key={filter}
                  style={[
                    styles.filterButton,
                    selectedFilter === filter &&
                      styles.selectedFilterButton,
                  ]}
                  onPress={() => setSelectedFilter(filter)}
                >
                  <Text
                    style={[
                      styles.filterText,
                      selectedFilter === filter &&
                        styles.selectedFilterText,
                    ]}
                  >
                    {filter}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.resultsHeading}>
              Advertisements ({filteredBusinesses.length})
            </Text>

            {errorMessage !== '' && (
              <Text style={styles.errorText}>
                {errorMessage}
              </Text>
            )}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons
              name="business-outline"
              size={45}
              color="#AAAAAA"
            />
            <Text style={styles.emptyText}>
              No business advertisements found.
            </Text>
          </View>
        }
      />

      {/* --------------------------------------------------
          ADMINISTRATOR ACTION MODAL
      -------------------------------------------------- */}

      <Modal
        visible={actionModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setActionModalVisible(false)}
      >
        <View style={styles.modalBackground}>
          <View style={styles.modalContainer}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalHeading}>
                {actionType === 'verify'
                  ? 'Verify Payment'
                  : actionType === 'deactivate'
                  ? 'Deactivate Advertisement'
                  : 'Reactivate Advertisement'}
              </Text>

              <Text style={styles.modalSubtitle}>
                {selectedBusiness?.businessName}
              </Text>

              {/* Payment reference is required for verification. */}
              {actionType === 'verify' && (
                <>
                  <Text style={styles.modalLabel}>
                    Bank Transaction Reference
                  </Text>

                  <TextInput
                    style={styles.modalInput}
                    value={paymentReference}
                    onChangeText={setPaymentReference}
                    placeholder="Enter payment reference"
                    autoCapitalize="characters"
                  />

                  <Text style={styles.paymentReminder}>
                    Check your actual bank statement or payment confirmation before verifying payment.
                  </Text>
                </>
              )}

              {/* Reason is required for every administrator action. */}
              <Text style={styles.modalLabel}>
                Administrator Reason
              </Text>

              <TextInput
                style={[
                  styles.modalInput,
                  styles.reasonInput,
                ]}
                value={adminReason}
                onChangeText={setAdminReason}
                placeholder="Explain why you are performing this action"
                multiline
                textAlignVertical="top"
                maxLength={200}
              />

              <TouchableOpacity
                style={[
                  styles.confirmButton,
                  savingAction && styles.disabledButton,
                ]}
                onPress={saveAdminAction}
                disabled={savingAction}
              >
                {savingAction ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.actionButtonText}>
                    Confirm Action
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setActionModalVisible(false)}
                disabled={savingAction}
              >
                <Text style={styles.cancelButtonText}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// 12. SCREEN STYLES
// --------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
  },

  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F6FA',
  },

  loadingText: {
    marginTop: 12,
    color: '#123B2A',
  },

  listContent: {
    padding: 16,
    paddingBottom: 40,
  },

  heading: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 15,
  },

  subtitle: {
    color: '#777777',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 7,
    marginBottom: 18,
  },

  statisticsContainer: {
    flexDirection: 'row',
    gap: 9,
  },

  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 13,
    alignItems: 'center',
    elevation: 2,
  },

  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  statLabel: {
    fontSize: 11,
    color: '#777777',
    marginTop: 4,
  },

  paymentStatistics: {
    backgroundColor: '#E8F2EC',
    borderRadius: 10,
    padding: 13,
    marginTop: 12,
    gap: 7,
  },

  paymentStatText: {
    color: '#123B2A',
    fontSize: 13,
    fontWeight: '600',
  },

  searchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 18,
    fontSize: 13,
  },

  filterHeading: {
    color: '#123B2A',
    fontWeight: 'bold',
    marginTop: 18,
    marginBottom: 10,
  },

  filterContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  filterButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },

  selectedFilterButton: {
    backgroundColor: '#123B2A',
    borderColor: '#123B2A',
  },

  filterText: {
    fontSize: 12,
    color: '#555555',
  },

  selectedFilterText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  resultsHeading: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 24,
    marginBottom: 12,
  },

  businessCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    marginBottom: 16,
    overflow: 'hidden',
    elevation: 2,
  },

  businessImage: {
    width: '100%',
    height: 170,
  },

  imagePlaceholder: {
    height: 140,
    backgroundColor: '#E8F2EC',
    justifyContent: 'center',
    alignItems: 'center',
  },

  placeholderText: {
    color: '#777777',
    marginTop: 7,
    fontSize: 12,
  },

  businessContent: {
    padding: 14,
  },

  businessName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  category: {
    color: '#16734A',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 5,
    marginBottom: 10,
  },

  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 7,
  },

  detailText: {
    color: '#777777',
    fontSize: 12,
    marginBottom: 5,
  },

  packageBox: {
    backgroundColor: '#F5F6FA',
    padding: 11,
    borderRadius: 9,
    marginTop: 8,
    marginBottom: 12,
  },

  packageText: {
    color: '#555555',
    fontSize: 12,
    marginBottom: 5,
  },

  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },

  statusLabel: {
    color: '#555555',
    fontSize: 13,
  },

  statusBadge: {
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },

  activeBadge: {
    backgroundColor: '#DDF3E5',
  },

  inactiveBadge: {
    backgroundColor: '#EEEEEE',
  },

  statusBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
  },

  activeText: {
    color: '#16733D',
  },

  inactiveText: {
    color: '#666666',
  },

  warningBox: {
    backgroundColor: '#FFF8E1',
    padding: 11,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 5,
  },

  warningText: {
    color: '#795500',
    fontSize: 11,
    flex: 1,
    lineHeight: 17,
  },

  infoBox: {
    backgroundColor: '#E8F2EC',
    padding: 11,
    borderRadius: 9,
    marginTop: 5,
  },

  infoText: {
    color: '#123B2A',
    fontSize: 11,
  },

  detailsButton: {
    backgroundColor: '#E8F2EC',
    padding: 12,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 12,
  },

  detailsButtonText: {
    color: '#123B2A',
    fontWeight: 'bold',
    fontSize: 13,
  },

  verifyButton: {
    backgroundColor: '#123B2A',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 10,
  },

  deactivateButton: {
    backgroundColor: '#B42318',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 10,
  },

  actionButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
  },

  emptyContainer: {
    alignItems: 'center',
    padding: 35,
  },

  emptyText: {
    color: '#777777',
    marginTop: 12,
  },

  errorText: {
    color: '#B42318',
    marginVertical: 10,
    fontSize: 12,
  },

  // Administrator modal styles.
  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },

  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 20,
    maxHeight: '85%',
  },

  modalHeading: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  modalSubtitle: {
    color: '#777777',
    marginTop: 7,
    marginBottom: 20,
  },

  modalLabel: {
    color: '#123B2A',
    fontWeight: 'bold',
    marginBottom: 8,
    marginTop: 12,
  },

  modalInput: {
    backgroundColor: '#F5F6FA',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 9,
    padding: 12,
    fontSize: 14,
  },

  reasonInput: {
    minHeight: 95,
  },

  paymentReminder: {
    color: '#946200',
    backgroundColor: '#FFF8E1',
    padding: 10,
    borderRadius: 8,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },

  confirmButton: {
    backgroundColor: '#123B2A',
    padding: 14,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 20,
  },

  disabledButton: {
    opacity: 0.6,
  },

  cancelButton: {
    backgroundColor: '#EEEEEE',
    padding: 14,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 10,
  },

  cancelButtonText: {
    color: '#333333',
    fontWeight: 'bold',
  },
});
