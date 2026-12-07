
import React, { useEffect, useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';

import {
  collection,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';

import { auth, db } from '../services/firebase';

// Information about each successful rental.
interface CommissionRecord {
  id: string;
  roomTitle?: string;
  tenantName?: string;
  tenantEmail?: string;
  agreedMonthlyRent?: number;
  commissionRate?: number;
  commissionAmount?: number;
  commissionStatus?: string;
  rentalProposalStatus?: string;
  tenantConfirmed?: boolean;
  commissionCreatedAt?: {
    toDate?: () => Date;
  } | null;
}

// Summary information displayed at the top of the dashboard.
interface CommissionSummary {
  confirmedRentals: number;
  totalCommission: number;
  pendingCommission: number;
  paidCommission: number;
}

export default function LandlordCommissionScreen() {
  // Store commission records retrieved from Firestore.
  const [records, setRecords] = useState<CommissionRecord[]>([]);

  // Control the loading indicator.
  const [loading, setLoading] = useState(true);

  // Control pull-to-refresh.
  const [refreshing, setRefreshing] = useState(false);

  // Store any Firebase error.
  const [errorMessage, setErrorMessage] = useState('');

  // Calculate dashboard totals from confirmed rental records.
  const summary: CommissionSummary = records.reduce(
    (totals, record) => {
      const amount = Number(record.commissionAmount || 0);

      totals.confirmedRentals += 1;
      totals.totalCommission += amount;

      if (record.commissionStatus === 'Paid') {
        totals.paidCommission += amount;
      } else {
        // Pending, or any status not verified as Paid,
        // remains included in the outstanding amount.
        totals.pendingCommission += amount;
      }

      return totals;
    },
    {
      confirmedRentals: 0,
      totalCommission: 0,
      pendingCommission: 0,
      paidCommission: 0,
    }
  );

  // Listen for enquiries belonging to the signed-in landlord.
  useEffect(() => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      setRecords([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    // We query by landlordId and filter confirmed rentals below.
    // This avoids requiring a new composite Firestore index.
    const landlordQuery = query(
      collection(db, 'enquiries'),
      where('landlordId', '==', currentUser.uid)
    );

    const unsubscribe = onSnapshot(
      landlordQuery,
      (snapshot) => {
        const commissionRecords: CommissionRecord[] =
          snapshot.docs
            .map((document) => ({
              id: document.id,
              ...(document.data() as Omit<CommissionRecord, 'id'>),
            }))
            .filter(
              (record) =>
                record.rentalProposalStatus === 'Confirmed' &&
                record.tenantConfirmed === true
            );

        // Show the newest commission records first.
        commissionRecords.sort((a, b) => {
          const dateA =
            a.commissionCreatedAt?.toDate?.()?.getTime() || 0;

          const dateB =
            b.commissionCreatedAt?.toDate?.()?.getTime() || 0;

          return dateB - dateA;
        });

        setRecords(commissionRecords);
        setErrorMessage('');
        setLoading(false);
        setRefreshing(false);
      },
      (error) => {
        console.log('Commission dashboard error:', error);

        setErrorMessage(
          'Unable to load commission records. Please try again.'
        );

        setLoading(false);
        setRefreshing(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Format amounts as South African Rand.
  const formatCurrency = (amount: number) => {
    return `R${Number(amount || 0).toLocaleString('en-ZA', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  // Format the date when the commission was created.
  const formatDate = (
    timestamp?: CommissionRecord['commissionCreatedAt']
  ) => {
    if (!timestamp?.toDate) {
      return 'Date unavailable';
    }

    return timestamp.toDate().toLocaleString('en-ZA');
  };

  // Pull-to-refresh feedback.
  const handleRefresh = () => {
    setRefreshing(true);

    // The Firestore listener will provide the latest records.
    // A short delay allows the refresh indicator to be visible.
    setTimeout(() => {
      setRefreshing(false);
    }, 1000);
  };

  // Display an individual confirmed rental.
  const renderCommission = ({
    item,
  }: {
    item: CommissionRecord;
  }) => {
    const status = item.commissionStatus || 'Pending';

    return (
      <View style={styles.recordCard}>
        <View style={styles.recordHeader}>
          <View style={styles.recordTitleContainer}>
            <Text style={styles.roomTitle}>
              {item.roomTitle || 'Room rental'}
            </Text>

            <Text style={styles.tenantName}>
              Tenant: {item.tenantName || 'Not provided'}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              status === 'Paid'
                ? styles.paidBadge
                : styles.pendingBadge,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                status === 'Paid'
                  ? styles.paidText
                  : styles.pendingText,
              ]}
            >
              {status}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.amountRow}>
          <Text style={styles.amountLabel}>
            Agreed monthly rent
          </Text>

          <Text style={styles.rentAmount}>
            {formatCurrency(Number(item.agreedMonthlyRent || 0))}
          </Text>
        </View>

        <View style={styles.amountRow}>
          <Text style={styles.amountLabel}>
            Commission rate
          </Text>

          <Text style={styles.amountValue}>
            10%
          </Text>
        </View>

        <View style={styles.commissionBox}>
          <Text style={styles.commissionLabel}>
            Find A Room commission
          </Text>

          <Text style={styles.commissionAmount}>
            {formatCurrency(Number(item.commissionAmount || 0))}
          </Text>
        </View>

        <Text style={styles.dateText}>
          Recorded: {formatDate(item.commissionCreatedAt)}
        </Text>

        <Text style={styles.noticeText}>
          {status === 'Paid'
            ? 'This commission is marked as paid following payment verification.'
            : 'Payment is still pending verification. Please follow the official payment process.'}
        </Text>
      </View>
    );
  };

  // Display the dashboard totals.
  const renderDashboardHeader = () => (
    <View>
      <View style={styles.header}>
        <Text style={styles.heading}>
          Commission Dashboard
        </Text>

        <Text style={styles.subtitle}>
          Track commissions from successful room rentals.
        </Text>
      </View>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>
          Total outstanding commission
        </Text>

        <Text style={styles.summaryAmount}>
          {formatCurrency(summary.pendingCommission)}
        </Text>

        <Text style={styles.summaryDescription}>
          Commission awaiting payment verification
        </Text>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>
            {summary.confirmedRentals}
          </Text>

          <Text style={styles.statLabel}>
            Successful rentals
          </Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statNumber}>
            {formatCurrency(summary.totalCommission)}
          </Text>

          <Text style={styles.statLabel}>
            Total commission
          </Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.pendingNumber}>
            {formatCurrency(summary.pendingCommission)}
          </Text>

          <Text style={styles.statLabel}>
            Pending
          </Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.paidNumber}>
            {formatCurrency(summary.paidCommission)}
          </Text>

          <Text style={styles.statLabel}>
            Paid
          </Text>
        </View>
      </View>

      <Text style={styles.sectionHeading}>
        Successful Rentals
      </Text>

      <Text style={styles.sectionSubtitle}>
        Commission is recorded after both landlord and tenant confirm the rental.
      </Text>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#123B2A" />

        <Text style={styles.loadingText}>
          Loading commission records...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {errorMessage ? (
        <Text style={styles.errorText}>
          {errorMessage}
        </Text>
      ) : (
        <FlatList
          data={records}
          keyExtractor={(item) => item.id}
          renderItem={renderCommission}
          ListHeaderComponent={renderDashboardHeader}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyEmoji}>💰</Text>

              <Text style={styles.emptyTitle}>
                No successful rentals yet
              </Text>

              <Text style={styles.emptyText}>
                When a tenant confirms a landlord's rental proposal,
                the commission record will appear here automatically.
              </Text>
            </View>
          }
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#123B2A"
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7F5',
    paddingHorizontal: 16,
    paddingTop: 20,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F4F7F5',
  },

  loadingText: {
    marginTop: 12,
    color: '#123B2A',
    fontSize: 14,
  },

  header: {
    marginBottom: 18,
  },

  heading: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  subtitle: {
    fontSize: 13,
    color: '#777777',
    marginTop: 6,
    lineHeight: 19,
  },

  summaryCard: {
    backgroundColor: '#123B2A',
    borderRadius: 16,
    padding: 20,
    marginBottom: 14,
  },

  summaryLabel: {
    color: '#D7E9DD',
    fontSize: 13,
  },

  summaryAmount: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: 'bold',
    marginTop: 10,
  },

  summaryDescription: {
    color: '#D7E9DD',
    fontSize: 12,
    marginTop: 6,
  },

  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },

  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    padding: 15,
    elevation: 2,
  },

  statNumber: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  pendingNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#B7791F',
  },

  paidNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#16803D',
  },

  statLabel: {
    color: '#777777',
    fontSize: 11,
    marginTop: 7,
  },

  sectionHeading: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 20,
  },

  sectionSubtitle: {
    fontSize: 12,
    color: '#777777',
    marginTop: 5,
    marginBottom: 12,
    lineHeight: 18,
  },

  recordCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
  },

  recordHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },

  recordTitleContainer: {
    flex: 1,
  },

  roomTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  tenantName: {
    color: '#777777',
    fontSize: 12,
    marginTop: 5,
  },

  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },

  pendingBadge: {
    backgroundColor: '#FFF0D5',
  },

  paidBadge: {
    backgroundColor: '#DDF4E5',
  },

  statusText: {
    fontSize: 11,
    fontWeight: 'bold',
  },

  pendingText: {
    color: '#946200',
  },

  paidText: {
    color: '#16803D',
  },

  divider: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 14,
  },

  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  amountLabel: {
    fontSize: 13,
    color: '#777777',
  },

  rentAmount: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  amountValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  commissionBox: {
    backgroundColor: '#EAF5ED',
    borderRadius: 10,
    padding: 13,
    marginTop: 4,
  },

  commissionLabel: {
    fontSize: 12,
    color: '#386747',
  },

  commissionAmount: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#16803D',
    marginTop: 5,
  },

  dateText: {
    color: '#888888',
    fontSize: 11,
    marginTop: 12,
  },

  noticeText: {
    fontSize: 11,
    color: '#777777',
    lineHeight: 17,
    marginTop: 8,
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 25,
    alignItems: 'center',
    marginTop: 10,
  },

  emptyEmoji: {
    fontSize: 42,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 12,
  },

  emptyText: {
    fontSize: 13,
    color: '#777777',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
  },

  errorText: {
    color: '#B42318',
    textAlign: 'center',
    marginTop: 30,
    fontSize: 14,
  },

  listContent: {
    paddingBottom: 30,
  },
});
