
import React, { useEffect, useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Modal,
} from 'react-native';

import {
  collection,
  onSnapshot,
  query,
  where,
  orderBy,
  doc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';

import { auth, db } from '../services/firebase';

// Describes the information stored in each tenant enquiry.
interface Enquiry {
  id: string;
  roomId: string;
  roomTitle: string;
  landlordId: string;
  landlordName: string;
  tenantId: string;
  tenantEmail: string;
  tenantName: string;
  tenantPhone: string;
  message: string;
  status: string;
  agreedMonthlyRent?: number;
  rentalProposalStatus?: string;
  rentalProposedBy?: string;
  rentalProposedAt?: {
    toDate?: () => Date;
  } | null;
  tenantConfirmed?: boolean;
  commissionAmount?: number;
  commissionStatus?: string;
  createdAt?: {
    toDate?: () => Date;
  } | null;
}

export default function LandlordEnquiriesScreen() {
  // Stores enquiries belonging to the logged-in landlord.
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);

  // Controls the loading indicator.
  const [loading, setLoading] = useState(true);

  // Stores Firestore error messages.
  const [errorMessage, setErrorMessage] = useState('');

  // Controls pull-to-refresh.
  const [refreshing, setRefreshing] = useState(false);

  // Stores the ID of the enquiry currently being updated.
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Stores the enquiry selected for the rental proposal.
  const [selectedEnquiry, setSelectedEnquiry] =
    useState<Enquiry | null>(null);

  // Stores the monthly rental amount entered by the landlord.
  const [rentAmount, setRentAmount] = useState('');

  // Controls the rental proposal modal.
  const [proposalModalVisible, setProposalModalVisible] =
    useState(false);

  // Controls the proposal submission button.
  const [savingProposal, setSavingProposal] = useState(false);

  // Listen for enquiries belonging to the signed-in landlord.
  useEffect(() => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      setEnquiries([]);
      setLoading(false);
      setErrorMessage('Please log in to view your enquiries.');
      return;
    }

    const enquiriesQuery = query(
      collection(db, 'enquiries'),
      where('landlordId', '==', currentUser.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      enquiriesQuery,
      (snapshot) => {
        const enquiryList: Enquiry[] = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<Enquiry, 'id'>),
        }));

        setEnquiries(enquiryList);
        setErrorMessage('');
        setLoading(false);
        setRefreshing(false);
      },
      (error) => {
        console.log('Landlord enquiries error:', error);

        setErrorMessage(
          'Unable to load enquiries. Please check your internet connection and Firestore permissions.'
        );

        setLoading(false);
        setRefreshing(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Count enquiries according to their current status.
  const pendingCount = enquiries.filter(
    (item) => item.status === 'Pending'
  ).length;

  const acceptedCount = enquiries.filter(
    (item) => item.status === 'Accepted'
  ).length;

  const rejectedCount = enquiries.filter(
    (item) => item.status === 'Rejected'
  ).length;

  // Display dates in a readable format.
  const formatDate = (
    createdAt?: Enquiry['createdAt']
  ) => {
    if (!createdAt?.toDate) {
      return 'Date unavailable';
    }

    return createdAt.toDate().toLocaleString('en-ZA');
  };

  // Ask the landlord to confirm before accepting or rejecting.
  const handleEnquiryResponse = (
    enquiry: Enquiry,
    newStatus: 'Accepted' | 'Rejected'
  ) => {
    if (enquiry.status !== 'Pending' || updatingId === enquiry.id) {
      return;
    }

    const actionMessage =
      newStatus === 'Accepted'
        ? 'Are you sure you want to accept this tenant enquiry?'
        : 'Are you sure you want to reject this tenant enquiry?';

    Alert.alert(
      `${newStatus} Enquiry`,
      actionMessage,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: newStatus,
          onPress: async () => {
            try {
              setUpdatingId(enquiry.id);

              await updateDoc(
                doc(db, 'enquiries', enquiry.id),
                {
                  status: newStatus,
                }
              );

              Alert.alert(
                'Success',
                `The tenant enquiry has been ${newStatus.toLowerCase()}.`
              );
            } catch (error) {
              console.log('Enquiry response error:', error);

              Alert.alert(
                'Update Failed',
                'Unable to update this enquiry. Please try again.'
              );
            } finally {
              setUpdatingId(null);
            }
          },
        },
      ]
    );
  };

  // Open the rent proposal form for an accepted enquiry.
  const openRentProposal = (enquiry: Enquiry) => {
    if (enquiry.status !== 'Accepted') {
      Alert.alert(
        'Enquiry not accepted',
        'You can only propose rent for an accepted enquiry.'
      );
      return;
    }

    if (enquiry.rentalProposalStatus) {
      Alert.alert(
        'Proposal already exists',
        'A rental proposal has already been submitted for this enquiry.'
      );
      return;
    }

    setSelectedEnquiry(enquiry);
    setRentAmount('');
    setProposalModalVisible(true);
  };

  // Save the landlord's proposed monthly rent.
  const submitRentProposal = async () => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      Alert.alert('Login required', 'Please log in first.');
      return;
    }

    if (!selectedEnquiry) {
      return;
    }

    if (selectedEnquiry.status !== 'Accepted') {
      Alert.alert(
        'Unavailable',
        'Only accepted enquiries can receive a rental proposal.'
      );
      return;
    }

    // Convert the text input into a number.
    const monthlyRent = Number(rentAmount.trim());

    // Validate the rental amount.
    if (
      !rentAmount.trim() ||
      !Number.isFinite(monthlyRent) ||
      monthlyRent <= 0 ||
      monthlyRent > 1000000
    ) {
      Alert.alert(
        'Invalid rental amount',
        'Please enter a valid monthly rental amount greater than R0.'
      );
      return;
    }

    if (savingProposal) {
      return;
    }

    try {
      setSavingProposal(true);

      // Save the proposal to the existing enquiry document.
      // The tenant will be able to see this proposal in My Enquiries.
      await updateDoc(
        doc(db, 'enquiries', selectedEnquiry.id),
        {
          agreedMonthlyRent: monthlyRent,
          rentalProposalStatus: 'AwaitingTenantConfirmation',
          rentalProposedBy: currentUser.uid,
          rentalProposedAt: serverTimestamp(),
        }
      );

      setProposalModalVisible(false);
      setSelectedEnquiry(null);
      setRentAmount('');

      Alert.alert(
        'Rental proposal submitted',
        `You proposed R${monthlyRent.toLocaleString('en-ZA')} per month. The tenant must now review and confirm this amount.`
      );
    } catch (error) {
      console.log('Rental proposal error:', error);

      Alert.alert(
        'Proposal not saved',
        'The rental proposal could not be saved. Please try again. If Firestore reports a permissions error, we must update the security rules before continuing.'
      );
    } finally {
      setSavingProposal(false);
    }
  };

  // Refresh the screen.
  const handleRefresh = () => {
    setRefreshing(true);

    // The real-time Firestore listener will retrieve updated data.
    setTimeout(() => setRefreshing(false), 1500);
  };

  // Show a message when the landlord has no enquiries.
  const renderEmptyState = () => (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyIcon}>📩</Text>

      <Text style={styles.emptyTitle}>
        No enquiries yet
      </Text>

      <Text style={styles.emptyDescription}>
        When tenants send enquiries about your rooms, their messages will appear here.
      </Text>
    </View>
  );

  // Display an individual enquiry card.
  const renderEnquiry = (enquiry: Enquiry) => {
    const statusStyle =
      enquiry.status === 'Accepted'
        ? styles.acceptedBadge
        : enquiry.status === 'Rejected'
        ? styles.rejectedBadge
        : styles.pendingBadge;

    const isUpdating = updatingId === enquiry.id;

    return (
      <View key={enquiry.id} style={styles.enquiryCard}>

        {/* Room information */}
        <View style={styles.roomHeader}>
          <View style={styles.roomHeadingContainer}>
            <Text style={styles.roomLabel}>
              ROOM ENQUIRY
            </Text>

            <Text style={styles.roomTitle}>
              {enquiry.roomTitle || 'Room advertisement'}
            </Text>
          </View>

          <Text style={[styles.statusBadge, statusStyle]}>
            {enquiry.status || 'Pending'}
          </Text>
        </View>

        <View style={styles.separator} />

        {/* Tenant information */}
        <Text style={styles.sectionTitle}>
          Tenant Details
        </Text>

        <Text style={styles.detailText}>
          Name: {enquiry.tenantName || 'Not provided'}
        </Text>

        <Text style={styles.detailText}>
          Phone: {enquiry.tenantPhone || 'Not provided'}
        </Text>

        <Text style={styles.detailText}>
          Email: {enquiry.tenantEmail || 'Not provided'}
        </Text>

        <View style={styles.separator} />

        {/* Tenant's original message */}
        <Text style={styles.sectionTitle}>
          Tenant's Message
        </Text>

        <View style={styles.messageBox}>
          <Text style={styles.messageText}>
            {enquiry.message || 'No message provided.'}
          </Text>
        </View>

        <Text style={styles.dateText}>
          Received: {formatDate(enquiry.createdAt)}
        </Text>

        {/* Accept and Reject buttons for pending enquiries */}
        {enquiry.status === 'Pending' && (
          <View style={styles.responseButtons}>
            <TouchableOpacity
              style={[
                styles.responseButton,
                styles.acceptButton,
                isUpdating && styles.disabledButton,
              ]}
              disabled={isUpdating}
              onPress={() =>
                handleEnquiryResponse(enquiry, 'Accepted')
              }
            >
              {isUpdating ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.responseButtonText}>
                  Accept
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.responseButton,
                styles.rejectButton,
                isUpdating && styles.disabledButton,
              ]}
              disabled={isUpdating}
              onPress={() =>
                handleEnquiryResponse(enquiry, 'Rejected')
              }
            >
              <Text style={styles.responseButtonText}>
                Reject
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Show the existing status */}
        {enquiry.status !== 'Pending' && (
          <Text style={styles.completedText}>
            This enquiry has already been {enquiry.status.toLowerCase()}.
          </Text>
        )}

        {/* Rental proposal section */}
        {enquiry.status === 'Accepted' && (
          <View style={styles.rentalSection}>
            <View style={styles.separator} />

            <Text style={styles.sectionTitle}>
              Successful Rental
            </Text>

            {!enquiry.rentalProposalStatus ? (
              <>
                <Text style={styles.rentalDescription}>
                  If you and this tenant have agreed to rent the room,
                  enter the agreed monthly rental amount below.
                </Text>

                <TouchableOpacity
                  style={styles.proposeRentButton}
                  onPress={() => openRentProposal(enquiry)}
                >
                  <Text style={styles.responseButtonText}>
                    Propose Agreed Rent
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.proposalInfo}>
                <Text style={styles.proposalLabel}>
                  Proposed monthly rent
                </Text>

                <Text style={styles.proposalAmount}>
                  R{Number(
                    enquiry.agreedMonthlyRent || 0
                  ).toLocaleString('en-ZA')}
                </Text>

                <Text style={styles.proposalStatus}>
                  {enquiry.rentalProposalStatus ===
                  'AwaitingTenantConfirmation'
                    ? 'Waiting for tenant confirmation'
                    : enquiry.rentalProposalStatus === 'Confirmed'
                    ? 'Rental confirmed by both parties'
                    : enquiry.rentalProposalStatus}
                </Text>

                {enquiry.rentalProposalStatus === 'Confirmed' && (
                  <>
                    <Text style={styles.commissionText}>
                      Find A Room commission: R
                      {Number(
                        enquiry.commissionAmount || 0
                      ).toLocaleString('en-ZA')}
                    </Text>

                    <Text style={styles.proposalStatus}>
                      Payment status: {enquiry.commissionStatus || 'Pending'}
                    </Text>
                  </>
                )}
              </View>
            )}
          </View>
        )}

      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#123B2A" />

        <Text style={styles.loadingText}>
          Loading your enquiries...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={['#123B2A']}
          />
        }
      >

        {/* Screen heading */}
        <Text style={styles.heading}>
          Landlord Enquiries
        </Text>

        <Text style={styles.subtitle}>
          View messages from tenants interested in your rooms.
        </Text>

        {/* Enquiry statistics */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.pendingNumber}>
              {pendingCount}
            </Text>

            <Text style={styles.statLabel}>
              Pending
            </Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.acceptedNumber}>
              {acceptedCount}
            </Text>

            <Text style={styles.statLabel}>
              Accepted
            </Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.rejectedNumber}>
              {rejectedCount}
            </Text>

            <Text style={styles.statLabel}>
              Rejected
            </Text>
          </View>
        </View>

        <Text style={styles.listHeading}>
          Messages from Tenants
        </Text>

        {errorMessage ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              {errorMessage}
            </Text>
          </View>
        ) : enquiries.length === 0 ? (
          renderEmptyState()
        ) : (
          enquiries.map(renderEnquiry)
        )}

      </ScrollView>

      {/* Modal for proposing the agreed monthly rent */}
      <Modal
        visible={proposalModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!savingProposal) {
            setProposalModalVisible(false);
          }
        }}
      >
        <View style={styles.modalBackground}>
          <View style={styles.modalCard}>
            <Text style={styles.modalHeading}>
              Propose Monthly Rent
            </Text>

            <Text style={styles.modalDescription}>
              Enter the monthly rental amount agreed with the tenant.
              The tenant must confirm this amount before the commission
              is recorded.
            </Text>

            <Text style={styles.modalTenant}>
              Tenant: {selectedEnquiry?.tenantName || 'Tenant'}
            </Text>

            <Text style={styles.inputLabel}>
              Agreed monthly rent (R)
            </Text>

            <TextInput
              style={styles.rentInput}
              value={rentAmount}
              onChangeText={setRentAmount}
              placeholder="Example: 2500"
              placeholderTextColor="#999999"
              keyboardType="decimal-pad"
              editable={!savingProposal}
            />

            {Number(rentAmount) > 0 && (
              <View style={styles.calculationBox}>
                <Text style={styles.calculationTitle}>
                  Estimated Find A Room commission (10%)
                </Text>

                <Text style={styles.calculationAmount}>
                  R{(Number(rentAmount) * 0.1).toLocaleString('en-ZA', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </Text>

                <Text style={styles.calculationNote}>
                  This is an estimate only. The commission is not recorded
                  until the tenant confirms the rental.
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[
                styles.submitProposalButton,
                savingProposal && styles.disabledButton,
              ]}
              onPress={submitRentProposal}
              disabled={savingProposal}
            >
              {savingProposal ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.responseButtonText}>
                  Submit Rental Proposal
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => {
                if (!savingProposal) {
                  setProposalModalVisible(false);
                }
              }}
              disabled={savingProposal}
            >
              <Text style={styles.cancelText}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// Screen styling.
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
  },

  scrollContent: {
    padding: 16,
    paddingBottom: 30,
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
    fontSize: 14,
  },

  heading: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 15,
  },

  subtitle: {
    fontSize: 14,
    color: '#777777',
    marginTop: 7,
    marginBottom: 20,
  },

  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 25,
  },

  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 16,
    marginHorizontal: 4,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 2,
  },

  pendingNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#D99000',
  },

  acceptedNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#16834A',
  },

  rejectedNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#D32F2F',
  },

  statLabel: {
    fontSize: 12,
    color: '#666666',
    marginTop: 5,
  },

  listHeading: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 14,
  },

  enquiryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
  },

  roomHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  roomHeadingContainer: {
    flex: 1,
    marginRight: 8,
  },

  roomLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#888888',
    letterSpacing: 1,
  },

  roomTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 5,
  },

  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 15,
    overflow: 'hidden',
    fontSize: 11,
    fontWeight: 'bold',
  },

  pendingBadge: {
    backgroundColor: '#FFF0CC',
    color: '#A66A00',
  },

  acceptedBadge: {
    backgroundColor: '#DDF5E5',
    color: '#16834A',
  },

  rejectedBadge: {
    backgroundColor: '#FCE1E1',
    color: '#C62828',
  },

  separator: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 14,
  },

  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 8,
  },

  detailText: {
    fontSize: 13,
    color: '#555555',
    marginBottom: 7,
  },

  messageBox: {
    backgroundColor: '#F5F6FA',
    borderRadius: 9,
    padding: 12,
  },

  messageText: {
    fontSize: 14,
    color: '#333333',
    lineHeight: 21,
  },

  dateText: {
    fontSize: 11,
    color: '#888888',
    marginTop: 14,
  },

  responseButtons: {
    flexDirection: 'row',
    marginTop: 18,
    gap: 10,
  },

  responseButton: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 45,
  },

  acceptButton: {
    backgroundColor: '#16834A',
  },

  rejectButton: {
    backgroundColor: '#C62828',
  },

  responseButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },

  disabledButton: {
    opacity: 0.6,
  },

  completedText: {
    fontSize: 12,
    color: '#777777',
    marginTop: 16,
    fontStyle: 'italic',
  },

  // Rental proposal section.
  rentalSection: {
    marginTop: 5,
  },

  rentalDescription: {
    fontSize: 13,
    color: '#666666',
    lineHeight: 20,
    marginBottom: 12,
  },

  proposeRentButton: {
    backgroundColor: '#123B2A',
    paddingVertical: 14,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 5,
  },

  proposalInfo: {
    backgroundColor: '#F1F6F2',
    borderRadius: 10,
    padding: 13,
  },

  proposalLabel: {
    color: '#666666',
    fontSize: 12,
  },

  proposalAmount: {
    color: '#123B2A',
    fontSize: 22,
    fontWeight: 'bold',
    marginTop: 5,
  },

  proposalStatus: {
    color: '#16834A',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
  },

  commissionText: {
    color: '#123B2A',
    fontWeight: 'bold',
    fontSize: 14,
    marginTop: 12,
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 25,
    alignItems: 'center',
    elevation: 2,
  },

  emptyIcon: {
    fontSize: 40,
    marginBottom: 12,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  emptyDescription: {
    fontSize: 13,
    color: '#777777',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
  },

  errorCard: {
    backgroundColor: '#FCE1E1',
    borderRadius: 10,
    padding: 15,
  },

  errorText: {
    color: '#B71C1C',
    fontSize: 13,
    lineHeight: 20,
  },

  // Rental proposal modal.
  modalBackground: {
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

  modalHeading: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  modalDescription: {
    color: '#666666',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 10,
  },

  modalTenant: {
    color: '#123B2A',
    fontWeight: '600',
    marginTop: 15,
  },

  inputLabel: {
    color: '#444444',
    fontWeight: '600',
    marginTop: 18,
    marginBottom: 8,
  },

  rentInput: {
    borderWidth: 1,
    borderColor: '#CCCCCC',
    borderRadius: 9,
    padding: 13,
    color: '#222222',
    fontSize: 17,
    backgroundColor: '#FAFAFA',
  },

  calculationBox: {
    backgroundColor: '#EAF4ED',
    padding: 13,
    borderRadius: 10,
    marginTop: 15,
  },

  calculationTitle: {
    color: '#123B2A',
    fontSize: 12,
    fontWeight: '600',
  },

  calculationAmount: {
    color: '#16834A',
    fontSize: 23,
    fontWeight: 'bold',
    marginTop: 5,
  },

  calculationNote: {
    color: '#666666',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 6,
  },

  submitProposalButton: {
    backgroundColor: '#159447',
    padding: 15,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 20,
  },

  cancelButton: {
    padding: 14,
    alignItems: 'center',
    marginTop: 5,
  },

  cancelText: {
    color: '#555555',
    fontSize: 15,
  },
});
