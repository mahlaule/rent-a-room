
import React, { useEffect, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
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

import { auth, db } from '../services/firebase';

// ==========================================
// TYPES
// ==========================================

interface CommissionRecord {
  id: string;
  roomTitle?: string;
  landlordId?: string;
  landlordName?: string;
  tenantId?: string;
  tenantName?: string;
  agreedMonthlyRent?: number;
  commissionRate?: number;
  commissionAmount?: number;
  commissionStatus?: string;
  tenantConfirmed?: boolean;
  commissionCreatedAt?: any;
  paymentReference?: string;
  paymentVerifiedBy?: string;
  paymentVerifiedAt?: any;
}

interface PlatformDocument {
  id: string;
  [key: string]: any;
}

interface ActivityItem {
  id: string;
  title: string;
  description: string;
  date: any;
  type: string;
}

// ==========================================
// HELPER FUNCTIONS
// ==========================================

// Format amounts as South African Rand.
const formatCurrency = (amount: number): string => {
  return `R${Number(amount || 0).toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

// Convert Firestore timestamps into readable dates.
const formatDate = (timestamp: any): string => {
  if (!timestamp) {
    return 'Date unavailable';
  }

  try {
    const date =
      typeof timestamp.toDate === 'function'
        ? timestamp.toDate()
        : new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
      return 'Date unavailable';
    }

    return date.toLocaleString('en-ZA');
  } catch {
    return 'Date unavailable';
  }
};

// Convert different date formats into milliseconds.
// This helps us sort recent platform activity.
const getTimestampValue = (timestamp: any): number => {
  if (!timestamp) {
    return 0;
  }

  try {
    if (typeof timestamp.toMillis === 'function') {
      return timestamp.toMillis();
    }

    if (typeof timestamp.toDate === 'function') {
      return timestamp.toDate().getTime();
    }

    return new Date(timestamp).getTime() || 0;
  } catch {
    return 0;
  }
};

// ==========================================
// ADMIN DASHBOARD
// ==========================================

export default function AdminDashboardScreen() {

  // ----------------------------------------
  // COMMISSION MANAGEMENT STATE
  // ----------------------------------------

  const [records, setRecords] = useState<CommissionRecord[]>([]);

  const [loading, setLoading] = useState(true);

  const [errorMessage, setErrorMessage] = useState('');

  const [selectedRecord, setSelectedRecord] =
    useState<CommissionRecord | null>(null);

  const [paymentReference, setPaymentReference] = useState('');

  const [saving, setSaving] = useState(false);

  // ----------------------------------------
  // PLATFORM MONITORING STATE
  // ----------------------------------------

  const [users, setUsers] = useState<PlatformDocument[]>([]);

  const [rooms, setRooms] = useState<PlatformDocument[]>([]);

  const [businesses, setBusinesses] =
    useState<PlatformDocument[]>([]);

  const [enquiries, setEnquiries] =
    useState<PlatformDocument[]>([]);

  // Track which monitoring collections have loaded.
  const [loadedCollections, setLoadedCollections] =
    useState<string[]>([]);

  const [monitoringError, setMonitoringError] = useState('');

  // Mark a collection as loaded.
  const markCollectionLoaded = (name: string) => {
    setLoadedCollections((previous) => {
      if (previous.includes(name)) {
        return previous;
      }

      return [...previous, name];
    });
  };

  // ----------------------------------------
  // 1. LOAD COMMISSION RECORDS
  // ----------------------------------------

  useEffect(() => {

    const currentUser = auth.currentUser;

    if (!currentUser) {
      setErrorMessage(
        'Please sign in to access the Admin Dashboard.'
      );

      setLoading(false);
      return;
    }

    // Listen to all tenant enquiries and commission records.
    const unsubscribe = onSnapshot(
      collection(db, 'enquiries'),

      (snapshot) => {

        // Only include enquiries where the tenant confirmed
        // and a commission amount was created.
        const commissionRecords: CommissionRecord[] =
          snapshot.docs
            .map((document) => ({
              id: document.id,
              ...document.data(),
            } as CommissionRecord))
            .filter(
              (item) =>
                item.tenantConfirmed === true &&
                typeof item.commissionAmount === 'number' &&
                typeof item.agreedMonthlyRent === 'number'
            );

        // Display the newest commission records first.
        commissionRecords.sort((a, b) => {
          const dateA =
            getTimestampValue(a.commissionCreatedAt);

          const dateB =
            getTimestampValue(b.commissionCreatedAt);

          return dateB - dateA;
        });

        setRecords(commissionRecords);
        setErrorMessage('');
        setLoading(false);
      },

      (error) => {
        console.log('Admin commission error:', error);

        setErrorMessage(
          'Unable to load commission records. Check Admin permissions.'
        );

        setLoading(false);
      }
    );

    return () => unsubscribe();

  }, []);

  // ----------------------------------------
  // 2. LOAD PLATFORM MONITORING DATA
  // ----------------------------------------

  useEffect(() => {

    const currentUser = auth.currentUser;

    if (!currentUser) {
      setMonitoringError('Please sign in to view platform statistics.');
      return;
    }

    // USERS COLLECTION
    // Reads all registered user profiles.
    const unsubscribeUsers = onSnapshot(
      collection(db, 'users'),

      (snapshot) => {

        const userList: PlatformDocument[] =
          snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          }));

        setUsers(userList);
        markCollectionLoaded('users');
        setMonitoringError('');
      },

      (error) => {
        console.log('Admin users monitoring error:', error);
        setMonitoringError(
          'Unable to load user statistics. Check Firestore permissions.'
        );
        markCollectionLoaded('users');
      }
    );

    // ROOMS COLLECTION
    // Reads all room advertisements.
    const unsubscribeRooms = onSnapshot(
      collection(db, 'rooms'),

      (snapshot) => {

        const roomList: PlatformDocument[] =
          snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          }));

        setRooms(roomList);
        markCollectionLoaded('rooms');
      },

      (error) => {
        console.log('Admin rooms monitoring error:', error);
        setMonitoringError(
          'Unable to load room statistics. Check Firestore permissions.'
        );
        markCollectionLoaded('rooms');
      }
    );

    // BUSINESSES COLLECTION
    // Reads all business advertisements.
    const unsubscribeBusinesses = onSnapshot(
      collection(db, 'businesses'),

      (snapshot) => {

        const businessList: PlatformDocument[] =
          snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          }));

        setBusinesses(businessList);
        markCollectionLoaded('businesses');
      },

      (error) => {
        console.log('Admin businesses monitoring error:', error);
        setMonitoringError(
          'Unable to load business statistics. Check Firestore permissions.'
        );
        markCollectionLoaded('businesses');
      }
    );

    // ENQUIRIES COLLECTION
    // Used for recent tenant and landlord activity.
    const unsubscribeEnquiries = onSnapshot(
      collection(db, 'enquiries'),

      (snapshot) => {

        const enquiryList: PlatformDocument[] =
          snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          }));

        setEnquiries(enquiryList);
        markCollectionLoaded('enquiries');
      },

      (error) => {
        console.log('Admin enquiries monitoring error:', error);
        setMonitoringError(
          'Unable to load enquiry activity. Check Firestore permissions.'
        );
        markCollectionLoaded('enquiries');
      }
    );

    // Stop all listeners when the dashboard closes.
    return () => {
      unsubscribeUsers();
      unsubscribeRooms();
      unsubscribeBusinesses();
      unsubscribeEnquiries();
    };

  }, []);

  // ----------------------------------------
  // 3. CALCULATE PLATFORM STATISTICS
  // ----------------------------------------

  const totalUsers = users.length;

  const totalTenants = users.filter(
    (user) => user.role === 'Tenant'
  ).length;

  const totalLandlords = users.filter(
    (user) => user.role === 'Landlord'
  ).length;

  const totalBusinessOwners = users.filter(
    (user) => user.role === 'Business Owner'
  ).length;

  const totalAdmins = users.filter(
    (user) => user.role === 'Admin'
  ).length;

  const totalRooms = rooms.length;

  const availableRooms = rooms.filter(
    (room) => room.status === 'Available'
  ).length;

  const occupiedRooms = rooms.filter(
    (room) => room.status === 'Occupied'
  ).length;

  // Total advertisements, including inactive advertisements.
  const totalBusinesses = businesses.length;

  // Count currently active advertisements separately.
  const activeBusinesses = businesses.filter(
    (business) => business.status === 'Active'
  ).length;

  const inactiveBusinesses = businesses.filter(
    (business) => business.status !== 'Active'
  ).length;

  const monitoringLoading = loadedCollections.length < 4;

  // ----------------------------------------
  // 4. RECENT PLATFORM ACTIVITY
  // ----------------------------------------

  const recentActivity = useMemo(() => {

    const activity: ActivityItem[] = [];

    // New user registrations.
    // Only profiles with a createdAt timestamp can appear here.
    users.forEach((user) => {

      if (user.createdAt) {
        activity.push({
          id: `user-${user.id}`,
          title: 'New user registration',
          description:
            `${user.fullName || 'A user'} registered as ${user.role || 'Unknown role'}.`,
          date: user.createdAt,
          type: 'User',
        });
      }

    });

    // New room advertisements.
    rooms.forEach((room) => {

      if (room.createdAt) {
        activity.push({
          id: `room-${room.id}`,
          title: 'New room advertisement',
          description:
            `${room.title || 'A room'} was listed. Status: ${room.status || 'Unknown'}.`,
          date: room.createdAt,
          type: 'Room',
        });
      }

    });

    // New business advertisements.
    businesses.forEach((business) => {

      if (business.createdAt) {
        activity.push({
          id: `business-${business.id}`,
          title: 'New business advertisement',
          description:
            `${business.businessName || 'A business'} was advertised.`,
          date: business.createdAt,
          type: 'Business',
        });
      }

    });

    // Tenant enquiries and rental confirmations.
    enquiries.forEach((enquiry) => {

      const activityDate =
        enquiry.commissionCreatedAt || enquiry.createdAt;

      if (activityDate) {

        activity.push({
          id: `enquiry-${enquiry.id}`,
          title: enquiry.tenantConfirmed
            ? 'Rental confirmed'
            : 'Tenant enquiry received',
          description:
            `${enquiry.tenantName || 'A tenant'} - ${enquiry.roomTitle || 'Room enquiry'}.`,
          date: activityDate,
          type: 'Enquiry',
        });

      }

    });

    // Sort newest activity first.
    activity.sort((a, b) => {
      return (
        getTimestampValue(b.date) -
        getTimestampValue(a.date)
      );
    });

    // Display the ten latest activities.
    return activity.slice(0, 10);

  }, [users, rooms, businesses, enquiries]);

  // ----------------------------------------
  // 5. COMMISSION CALCULATIONS
  // ----------------------------------------

  const totalCommission = records.reduce(
    (total, item) =>
      total + (item.commissionAmount ?? 0),
    0
  );

  const pendingCommission = records
    .filter((item) => item.commissionStatus !== 'Paid')
    .reduce(
      (total, item) =>
        total + (item.commissionAmount ?? 0),
      0
    );

  const paidCommission = records
    .filter((item) => item.commissionStatus === 'Paid')
    .reduce(
      (total, item) =>
        total + (item.commissionAmount ?? 0),
      0
    );

  // ----------------------------------------
  // 6. PAYMENT VERIFICATION
  // ----------------------------------------

  const openVerification = (item: CommissionRecord) => {

    if (item.commissionStatus === 'Paid') {
      Alert.alert(
        'Already paid',
        'This commission has already been marked as Paid.'
      );

      return;
    }

    setSelectedRecord(item);
    setPaymentReference('');
  };

  const closeVerification = () => {

    if (saving) {
      return;
    }

    setSelectedRecord(null);
    setPaymentReference('');
  };

  const verifyPayment = () => {

    const currentUser = auth.currentUser;
    const reference = paymentReference.trim();

    if (!currentUser) {
      Alert.alert(
        'Sign in required',
        'Please sign in again.'
      );
      return;
    }

    if (!selectedRecord) {
      return;
    }

    if (reference.length < 3 || reference.length > 100) {
      Alert.alert(
        'Invalid reference',
        'Enter a payment reference between 3 and 100 characters.'
      );
      return;
    }

    if (selectedRecord.commissionStatus === 'Paid') {
      Alert.alert(
        'Already paid',
        'This commission has already been verified.'
      );

      closeVerification();
      return;
    }

    Alert.alert(
      'Confirm payment verification',

      `Have you checked your bank account and confirmed receipt of ${formatCurrency(
        selectedRecord.commissionAmount ?? 0
      )}?\n\nReference: ${reference}`,

      [
        {
          text: 'Cancel',
          style: 'cancel',
        },

        {
          text: 'Confirm payment',

          onPress: async () => {

            try {

              setSaving(true);

              // Firestore Rules independently check Admin permission.
              await updateDoc(
                doc(db, 'enquiries', selectedRecord.id),

                {
                  commissionStatus: 'Paid',
                  paymentReference: reference,
                  paymentVerifiedBy: currentUser.uid,
                  paymentVerifiedAt: serverTimestamp(),
                }
              );

              setSelectedRecord(null);
              setPaymentReference('');

              Alert.alert(
                'Payment verified',
                'The commission has been marked as Paid.'
              );

            } catch (error) {

              console.log('Payment verification error:', error);

              Alert.alert(
                'Verification failed',
                'Unable to update this commission. Check your Admin permissions and try again.'
              );

            } finally {

              setSaving(false);

            }

          },
        },
      ]
    );

  };

  // ----------------------------------------
  // 7. RENDER COMMISSION RECORD
  // ----------------------------------------

  const renderCommission = ({
    item,
  }: {
    item: CommissionRecord;
  }) => {

    const isPaid = item.commissionStatus === 'Paid';

    return (

      <View style={styles.recordCard}>

        <View style={styles.recordHeader}>

          <Text style={styles.roomTitle}>
            {item.roomTitle || 'Room rental'}
          </Text>

          <View
            style={[
              styles.statusBadge,
              isPaid ? styles.paidBadge : styles.pendingBadge,
            ]}
          >
            <Text style={styles.statusText}>
              {item.commissionStatus || 'Pending'}
            </Text>
          </View>

        </View>

        <View style={styles.divider} />

        <Text style={styles.detailLabel}>Landlord</Text>

        <Text style={styles.detailValue}>
          {item.landlordName || item.landlordId || 'Unavailable'}
        </Text>

        <Text style={styles.detailLabel}>Tenant</Text>

        <Text style={styles.detailValue}>
          {item.tenantName || item.tenantId || 'Unavailable'}
        </Text>

        <View style={styles.divider} />

        <View style={styles.amountRow}>

          <Text style={styles.detailLabel}>
            Agreed monthly rent
          </Text>

          <Text style={styles.amountValue}>
            {formatCurrency(item.agreedMonthlyRent ?? 0)}
          </Text>

        </View>

        <View style={styles.amountRow}>

          <Text style={styles.detailLabel}>
            Commission rate
          </Text>

          <Text style={styles.amountValue}>
            {((item.commissionRate ?? 0.10) * 100).toFixed(0)}%
          </Text>

        </View>

        <View style={styles.commissionBox}>

          <Text style={styles.commissionLabel}>
            Find A Room commission
          </Text>

          <Text style={styles.commissionAmount}>
            {formatCurrency(item.commissionAmount ?? 0)}
          </Text>

        </View>

        <Text style={styles.dateText}>
          Recorded: {formatDate(item.commissionCreatedAt)}
        </Text>

        {isPaid ? (

          <View style={styles.verifiedBox}>

            <Text style={styles.verifiedTitle}>
              Payment verified
            </Text>

            <Text style={styles.verifiedText}>
              Reference: {item.paymentReference || 'Not recorded'}
            </Text>

            <Text style={styles.verifiedText}>
              Verified: {formatDate(item.paymentVerifiedAt)}
            </Text>

            <Text style={styles.verifiedText}>
              Admin UID: {item.paymentVerifiedBy || 'Unavailable'}
            </Text>

          </View>

        ) : (

          <TouchableOpacity
            style={styles.verifyButton}
            onPress={() => openVerification(item)}
          >
            <Text style={styles.verifyButtonText}>
              Verify Payment & Mark as Paid
            </Text>
          </TouchableOpacity>

        )}

      </View>

    );

  };

  // ----------------------------------------
  // 8. LOADING SCREEN
  // ----------------------------------------

  if (loading) {

    return (

      <View style={styles.loadingContainer}>

        <ActivityIndicator
          size="large"
          color="#123B2A"
        />

        <Text style={styles.loadingText}>
          Loading administrator dashboard...
        </Text>

      </View>

    );

  }

  // ==========================================
  // MAIN ADMIN DASHBOARD
  // ==========================================

  return (

    <View style={styles.container}>

      <FlatList
        data={records}
        keyExtractor={(item) => item.id}
        renderItem={renderCommission}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}

        ListHeaderComponent={

          <View>

            {/* DASHBOARD HEADING */}

            <Text style={styles.headerTitle}>
              Admin Dashboard
            </Text>

            <Text style={styles.headerSubtitle}>
              Find A Room platform management
            </Text>

            {errorMessage !== '' && (
              <Text style={styles.errorText}>
                {errorMessage}
              </Text>
            )}

            {/* ================================= */}
            {/* PLATFORM ACTIVITY MONITORING */}
            {/* ================================= */}

            <Text style={styles.sectionTitle}>
              Platform Activity Monitoring
            </Text>

            <Text style={styles.sectionSubtitle}>
              Live statistics from your Find A Room platform.
            </Text>

            {monitoringLoading && (

              <View style={styles.monitoringLoading}>
                <ActivityIndicator color="#123B2A" />
                <Text style={styles.smallLoadingText}>
                  Loading platform statistics...
                </Text>
              </View>

            )}

            {monitoringError !== '' && (

              <View style={styles.monitoringError}>
                <Text style={styles.monitoringErrorText}>
                  {monitoringError}
                </Text>
              </View>

            )}

            {/* USER STATISTICS */}

            <Text style={styles.subsectionTitle}>
              Registered Users
            </Text>

            <View style={styles.statsGrid}>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {totalUsers}
                </Text>
                <Text style={styles.statLabel}>
                  Total Users
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {totalTenants}
                </Text>
                <Text style={styles.statLabel}>
                  Tenants
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {totalLandlords}
                </Text>
                <Text style={styles.statLabel}>
                  Landlords
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {totalBusinessOwners}
                </Text>
                <Text style={styles.statLabel}>
                  Business Owners
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {totalAdmins}
                </Text>
                <Text style={styles.statLabel}>
                  Administrators
                </Text>
              </View>

            </View>

            {/* ROOM STATISTICS */}

            <Text style={styles.subsectionTitle}>
              Room Listings
            </Text>

            <View style={styles.statsGrid}>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {totalRooms}
                </Text>
                <Text style={styles.statLabel}>
                  Total Rooms
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {availableRooms}
                </Text>
                <Text style={styles.statLabel}>
                  Available
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {occupiedRooms}
                </Text>
                <Text style={styles.statLabel}>
                  Occupied
                </Text>
              </View>

            </View>

            {/* BUSINESS STATISTICS */}

            <Text style={styles.subsectionTitle}>
              Business Advertisements
            </Text>

            <View style={styles.statsGrid}>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {totalBusinesses}
                </Text>
                <Text style={styles.statLabel}>
                  Total Advertisements
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {activeBusinesses}
                </Text>
                <Text style={styles.statLabel}>
                  Active
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {inactiveBusinesses}
                </Text>
                <Text style={styles.statLabel}>
                  Inactive
                </Text>
              </View>

            </View>

            {/* RECENT PLATFORM ACTIVITY */}

            <Text style={styles.sectionTitle}>
              Recent Platform Activity
            </Text>

            <Text style={styles.sectionSubtitle}>
              Latest registrations, advertisements and enquiries.
            </Text>

            {recentActivity.length === 0 ? (

              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  No recent activity available
                </Text>

                <Text style={styles.emptyText}>
                  Activity will appear here when records contain
                  a createdAt or commissionCreatedAt timestamp.
                </Text>
              </View>

            ) : (

              recentActivity.map((activity) => (

                <View
                  key={activity.id}
                  style={styles.activityCard}
                >

                  <View style={styles.activityHeader}>

                    <Text style={styles.activityTitle}>
                      {activity.title}
                    </Text>

                    <Text style={styles.activityType}>
                      {activity.type}
                    </Text>

                  </View>

                  <Text style={styles.activityDescription}>
                    {activity.description}
                  </Text>

                  <Text style={styles.activityDate}>
                    {formatDate(activity.date)}
                  </Text>

                </View>

              ))

            )}

            {/* ================================= */}
            {/* COMMISSION MANAGEMENT */}
            {/* ================================= */}

            <Text style={styles.sectionTitle}>
              Commission Management
            </Text>

            <Text style={styles.sectionSubtitle}>
              Monitor commission earned from successful rentals.
            </Text>

            {/* TOTAL COMMISSION */}

            <View style={styles.totalCard}>

              <Text style={styles.totalLabel}>
                Total commission recorded
              </Text>

              <Text style={styles.totalAmount}>
                {formatCurrency(totalCommission)}
              </Text>

              <Text style={styles.totalDescription}>
                Commission from tenant-confirmed rentals
              </Text>

            </View>

            {/* PENDING AND PAID COMMISSION */}

            <View style={styles.summaryRow}>

              <View style={styles.summaryCard}>

                <Text style={styles.summaryLabel}>
                  Pending
                </Text>

                <Text style={styles.pendingAmount}>
                  {formatCurrency(pendingCommission)}
                </Text>

              </View>

              <View style={styles.summaryCard}>

                <Text style={styles.summaryLabel}>
                  Paid
                </Text>

                <Text style={styles.paidAmount}>
                  {formatCurrency(paidCommission)}
                </Text>

              </View>

            </View>

            <View style={styles.countCard}>

              <Text style={styles.countNumber}>
                {records.length}
              </Text>

              <Text style={styles.countLabel}>
                Successful rentals
              </Text>

            </View>

            <Text style={styles.sectionTitle}>
              Successful Rentals
            </Text>

            <Text style={styles.sectionSubtitle}>
              Verify received payments before marking commissions as Paid.
            </Text>

          </View>

        }

        ListEmptyComponent={

          <View style={styles.emptyCard}>

            <Text style={styles.emptyTitle}>
              No commission records yet
            </Text>

            <Text style={styles.emptyText}>
              Confirmed rentals will appear here automatically.
            </Text>

          </View>

        }

      />

      {/* ================================= */}
      {/* PAYMENT VERIFICATION MODAL */}
      {/* ================================= */}

      <Modal
        visible={selectedRecord !== null}
        transparent
        animationType="slide"
        onRequestClose={closeVerification}
      >

        <View style={styles.modalOverlay}>

          <View style={styles.modalCard}>

            <Text style={styles.modalTitle}>
              Verify Commission Payment
            </Text>

            <Text style={styles.modalDescription}>
              Enter the bank transaction reference after confirming
              that the money was received.
            </Text>

            <Text style={styles.modalAmount}>
              {formatCurrency(selectedRecord?.commissionAmount ?? 0)}
            </Text>

            <Text style={styles.inputLabel}>
              Bank payment reference
            </Text>

            <TextInput
              style={styles.referenceInput}
              value={paymentReference}
              onChangeText={setPaymentReference}
              placeholder="Enter payment reference"
              autoCapitalize="characters"
              editable={!saving}
              maxLength={100}
            />

            <TouchableOpacity
              style={[
                styles.verifyButton,
                saving && styles.disabledButton,
              ]}
              onPress={verifyPayment}
              disabled={saving}
            >

              {saving ? (

                <ActivityIndicator color="#FFFFFF" />

              ) : (

                <Text style={styles.verifyButtonText}>
                  Verify Payment & Mark as Paid
                </Text>

              )}

            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={closeVerification}
              disabled={saving}
            >

              <Text style={styles.cancelButtonText}>
                Cancel
              </Text>

            </TouchableOpacity>

          </View>

        </View>

      </Modal>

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
  },

  content: {
    padding: 16,
    paddingBottom: 35,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F6FA',
  },

  loadingText: {
    marginTop: 12,
    color: '#123B2A',
    fontSize: 14,
  },

  headerTitle: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 10,
  },

  headerSubtitle: {
    fontSize: 13,
    color: '#777777',
    marginTop: 5,
    marginBottom: 20,
  },

  sectionTitle: {
    color: '#123B2A',
    fontSize: 19,
    fontWeight: 'bold',
    marginTop: 22,
  },

  sectionSubtitle: {
    color: '#777777',
    fontSize: 12,
    marginTop: 5,
    marginBottom: 14,
  },

  subsectionTitle: {
    color: '#123B2A',
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 10,
  },

  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 8,
  },

  statCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 15,
    elevation: 2,
  },

  statNumber: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  statLabel: {
    fontSize: 12,
    color: '#777777',
    marginTop: 5,
  },

  monitoringLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F2EC',
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },

  smallLoadingText: {
    marginLeft: 10,
    color: '#123B2A',
    fontSize: 12,
  },

  monitoringError: {
    backgroundColor: '#FDE8E8',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },

  monitoringErrorText: {
    color: '#A12626',
    fontSize: 12,
  },

  activityCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    elevation: 2,
  },

  activityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },

  activityTitle: {
    flex: 1,
    color: '#123B2A',
    fontSize: 13,
    fontWeight: 'bold',
  },

  activityType: {
    color: '#397456',
    backgroundColor: '#E8F2EC',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    fontSize: 10,
    fontWeight: 'bold',
  },

  activityDescription: {
    color: '#555555',
    fontSize: 12,
    marginTop: 8,
    lineHeight: 18,
  },

  activityDate: {
    color: '#999999',
    fontSize: 10,
    marginTop: 8,
  },

  totalCard: {
    backgroundColor: '#123B2A',
    borderRadius: 16,
    padding: 20,
    marginTop: 10,
    marginBottom: 14,
  },

  totalLabel: {
    color: '#DCEBE4',
    fontSize: 13,
  },

  totalAmount: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: 'bold',
    marginVertical: 10,
  },

  totalDescription: {
    color: '#DCEBE4',
    fontSize: 12,
  },

  summaryRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },

  summaryCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    padding: 15,
    elevation: 2,
  },

  summaryLabel: {
    color: '#777777',
    fontSize: 12,
    marginBottom: 9,
  },

  pendingAmount: {
    color: '#D97706',
    fontSize: 18,
    fontWeight: 'bold',
  },

  paidAmount: {
    color: '#008A50',
    fontSize: 18,
    fontWeight: 'bold',
  },

  countCard: {
    backgroundColor: '#FFFFFF',
    padding: 17,
    borderRadius: 13,
    alignItems: 'center',
    marginBottom: 20,
    elevation: 2,
  },

  countNumber: {
    fontSize: 27,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  countLabel: {
    color: '#777777',
    fontSize: 12,
    marginTop: 4,
  },

  recordCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 15,
    marginBottom: 14,
    elevation: 2,
  },

  recordHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },

  roomTitle: {
    flex: 1,
    color: '#123B2A',
    fontSize: 16,
    fontWeight: 'bold',
  },

  statusBadge: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
  },

  pendingBadge: {
    backgroundColor: '#FCE7C2',
  },

  paidBadge: {
    backgroundColor: '#D5F3E3',
  },

  statusText: {
    color: '#333333',
    fontSize: 11,
    fontWeight: 'bold',
  },

  divider: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 12,
  },

  detailLabel: {
    color: '#888888',
    fontSize: 12,
    marginTop: 7,
  },

  detailValue: {
    color: '#333333',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 3,
  },

  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 5,
  },

  amountValue: {
    color: '#123B2A',
    fontSize: 13,
    fontWeight: 'bold',
  },

  commissionBox: {
    backgroundColor: '#E8F2EC',
    padding: 13,
    borderRadius: 10,
    marginTop: 12,
  },

  commissionLabel: {
    color: '#397456',
    fontSize: 12,
  },

  commissionAmount: {
    color: '#008A50',
    fontSize: 21,
    fontWeight: 'bold',
    marginTop: 5,
  },

  dateText: {
    color: '#999999',
    fontSize: 10,
    marginTop: 12,
  },

  verifyButton: {
    backgroundColor: '#123B2A',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 15,
  },

  verifyButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
    textAlign: 'center',
  },

  verifiedBox: {
    backgroundColor: '#E8F2EC',
    borderRadius: 10,
    padding: 12,
    marginTop: 15,
  },

  verifiedTitle: {
    color: '#087443',
    fontWeight: 'bold',
    fontSize: 14,
    marginBottom: 6,
  },

  verifiedText: {
    color: '#456B58',
    fontSize: 11,
    marginTop: 4,
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    padding: 22,
    borderRadius: 13,
    alignItems: 'center',
    marginBottom: 14,
  },

  emptyTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 8,
  },

  emptyText: {
    fontSize: 12,
    color: '#777777',
    textAlign: 'center',
    lineHeight: 19,
  },

  errorText: {
    color: '#A12626',
    fontSize: 12,
    marginBottom: 12,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },

  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },

  modalTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  modalDescription: {
    fontSize: 13,
    color: '#666666',
    lineHeight: 19,
    marginTop: 10,
  },

  modalAmount: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#087443',
    marginVertical: 16,
  },

  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#333333',
    marginBottom: 7,
  },

  referenceInput: {
    borderWidth: 1,
    borderColor: '#CCCCCC',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: '#222222',
    fontSize: 14,
  },

  disabledButton: {
    opacity: 0.6,
  },

  cancelButton: {
    alignItems: 'center',
    padding: 13,
    marginTop: 5,
  },

  cancelButtonText: {
    color: '#666666',
    fontWeight: '600',
  },

});
