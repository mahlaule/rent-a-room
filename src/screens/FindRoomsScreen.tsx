import React, { useEffect, useState } from 'react';

import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Image,
  TouchableOpacity,
  Linking,
  Alert,
  Modal,
  ScrollView,
} from 'react-native';

import {
  collection,
  onSnapshot,
  orderBy,
  query,
  addDoc,
  doc,
  updateDoc,
  serverTimestamp,
  where,
} from 'firebase/firestore';

import { auth, db } from '../services/firebase';

// Room information stored in Firestore.
interface Room {
  id: string;
  title: string;
  description: string;
  price: number;
  location: string;
  address: string;
  status: 'Available' | 'Occupied';
  landlordName: string;
  landlordEmail: string;
  ownerId: string;
  imageUrl?: string;
}

// Enquiry information stored in Firestore.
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
  status: 'Pending' | 'Accepted' | 'Rejected' | string;
  createdAt?: {
    toDate?: () => Date;
  } | null;

  // Rental proposal and commission information.
  agreedMonthlyRent?: number;
  rentalProposalStatus?: 'AwaitingTenantConfirmation' | 'Confirmed' | string;
  commissionAmount?: number;
  commissionStatus?: string;
}

export default function FindRoomsScreen() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  // Stores the signed-in tenant's enquiries.
  const [myEnquiries, setMyEnquiries] = useState<Enquiry[]>([]);
  const [enquiriesLoading, setEnquiriesLoading] = useState(true);

  // Selected room for the enquiry form.
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);

  // Tenant enquiry form fields.
  const [tenantName, setTenantName] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [message, setMessage] = useState('');

  // Controls enquiry submission.
  const [sending, setSending] = useState(false);

  // Stores the enquiry currently being confirmed to prevent double taps.
  const [confirmingEnquiryId, setConfirmingEnquiryId] = useState<string | null>(null);

  // Listen for room advertisements in Firebase.
  useEffect(() => {
    const roomsQuery = query(
      collection(db, 'rooms'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      roomsQuery,
      (snapshot) => {
        const roomList: Room[] = snapshot.docs.map((document) => ({
          id: document.id,
          ...(document.data() as Omit<Room, 'id'>),
        }));

        setRooms(roomList);
        setLoading(false);
        setErrorMessage('');
      },
      (error) => {
        console.log('Firebase room error:', error);
        setErrorMessage('Unable to load rooms. Please try again.');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Listen in real time for enquiries sent by the signed-in tenant.
  // When a landlord accepts or rejects an enquiry, this listener
  // automatically receives the updated status from Firestore.
  useEffect(() => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      setMyEnquiries([]);
      setEnquiriesLoading(false);
      return;
    }

    setEnquiriesLoading(true);

    // We filter by tenantId. We sort the results below in JavaScript
    // to avoid requiring an additional Firestore composite index.
    const tenantEnquiriesQuery = query(
      collection(db, 'enquiries'),
      where('tenantId', '==', currentUser.uid)
    );

    const unsubscribe = onSnapshot(
      tenantEnquiriesQuery,
      (snapshot) => {
        const enquiryList: Enquiry[] = snapshot.docs.map((document) => ({
          id: document.id,
          ...(document.data() as Omit<Enquiry, 'id'>),
        }));

        // Show the newest enquiries first.
        enquiryList.sort((a, b) => {
          const dateA = a.createdAt?.toDate?.()?.getTime() || 0;
          const dateB = b.createdAt?.toDate?.()?.getTime() || 0;

          return dateB - dateA;
        });

        setMyEnquiries(enquiryList);
        setEnquiriesLoading(false);
      },
      (error) => {
        console.log('Tenant enquiries error:', error);
        setEnquiriesLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Only show available rooms matching the search.
  const filteredRooms = rooms.filter((room) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      (room.title || '').toLowerCase().includes(searchText) ||
      (room.location || '').toLowerCase().includes(searchText) ||
      (room.address || '').toLowerCase().includes(searchText) ||
      (room.description || '').toLowerCase().includes(searchText);

    return room.status === 'Available' && matchesSearch;
  });

  // Open the tenant enquiry form.
  const openEnquiryForm = (room: Room) => {
    if (!auth.currentUser) {
      Alert.alert(
        'Sign in required',
        'Please sign in before sending a room enquiry.'
      );
      return;
    }

    if (!room.ownerId) {
      Alert.alert(
        'Unavailable',
        'The landlord information for this room is incomplete.'
      );
      return;
    }

    setSelectedRoom(room);
    setTenantName('');
    setTenantPhone('');
    setMessage(
      `Hello, I am interested in your room: ${room.title}. Please contact me with more information.`
    );
  };

  // Save the enquiry in Firestore.
  const submitEnquiry = async () => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      Alert.alert('Sign in required', 'Please sign in first.');
      return;
    }

    if (!selectedRoom) {
      return;
    }

    if (
      !tenantName.trim() ||
      !tenantPhone.trim() ||
      !message.trim()
    ) {
      Alert.alert(
        'Missing information',
        'Please enter your name, phone number and message.'
      );
      return;
    }

    if (!/^[0-9+\s()-]{7,20}$/.test(tenantPhone.trim())) {
      Alert.alert(
        'Invalid phone number',
        'Please enter a valid contact number.'
      );
      return;
    }

    try {
      setSending(true);

      await addDoc(collection(db, 'enquiries'), {
        roomId: selectedRoom.id,
        roomTitle: selectedRoom.title,
        landlordId: selectedRoom.ownerId,
        landlordName: selectedRoom.landlordName || '',
        tenantId: currentUser.uid,
        tenantEmail: currentUser.email || '',
        tenantName: tenantName.trim(),
        tenantPhone: tenantPhone.trim(),
        message: message.trim(),
        status: 'Pending',
        createdAt: serverTimestamp(),
      });

      setSelectedRoom(null);

      Alert.alert(
        'Enquiry sent',
        'Your enquiry has been sent to the landlord successfully. You can check its status under My Enquiries.'
      );
    } catch (error) {
      console.log('Enquiry submission error:', error);

      Alert.alert(
        'Error',
        'Your enquiry could not be sent. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  // Confirm the rent proposed by the landlord.
  // Firestore Security Rules independently check the tenant, rent and 10% calculation.
  const confirmRentalAmount = (item: Enquiry) => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      Alert.alert(
        'Sign in required',
        'Please sign in to confirm the rental amount.'
      );
      return;
    }

    if (item.tenantId !== currentUser.uid) {
      Alert.alert(
        'Not authorised',
        'Only the tenant who sent this enquiry can confirm the amount.'
      );
      return;
    }

    const monthlyRent = Number(item.agreedMonthlyRent);

    if (!Number.isFinite(monthlyRent) || monthlyRent <= 0) {
      Alert.alert(
        'Invalid rental amount',
        'The landlord proposal does not contain a valid monthly rent.'
      );
      return;
    }

    // Calculate the 10% commission.
    const commissionAmount = Number((monthlyRent * 0.10).toFixed(2));

    // Ask the tenant to approve the amount before saving it.
    Alert.alert(
      'Confirm Rental Agreement',
      `You are confirming a monthly rent of R${monthlyRent.toLocaleString('en-ZA')}.

Find A Room commission (10%): R${commissionAmount.toLocaleString('en-ZA', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}.

Do you agree to this rental amount?`,
      [
        {
          text: 'Review Later',
          style: 'cancel',
        },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              setConfirmingEnquiryId(item.id);

              // Save tenant confirmation and commission details together.
              await updateDoc(doc(db, 'enquiries', item.id), {
                rentalProposalStatus: 'Confirmed',
                tenantConfirmed: true,
                tenantConfirmedBy: currentUser.uid,
                tenantConfirmedAt: serverTimestamp(),
                commissionRate: 0.10,
                commissionAmount,
                commissionStatus: 'Pending',
                commissionCreatedAt: serverTimestamp(),
              });

              Alert.alert(
                'Rental amount confirmed',
                'Your confirmation has been saved. The Find A Room commission is recorded as Pending verification.'
              );
            } catch (error) {
              console.log('Rental confirmation error:', error);

              Alert.alert(
                'Confirmation failed',
                'We could not save your confirmation. Please check your connection and try again.'
              );
            } finally {
              setConfirmingEnquiryId(null);
            }
          },
        },
      ]
    );
  };

  // Contact landlord through the tenant's email application.
  const contactLandlord = async (email: string, title: string) => {
    if (!email) {
      Alert.alert(
        'Contact unavailable',
        'The landlord has not provided an email address.'
      );
      return;
    }

    const subject = encodeURIComponent(`Enquiry about ${title}`);
    const emailUrl = `mailto:${email}?subject=${subject}`;

    try {
      await Linking.openURL(emailUrl);
    } catch (error) {
      Alert.alert(
        'Error',
        'Could not open your email application.'
      );
    }
  };

  // Return the correct colour for each enquiry status.
  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'Accepted':
        return styles.acceptedBadge;

      case 'Rejected':
        return styles.rejectedBadge;

      default:
        return styles.pendingBadge;
    }
  };

  // Return a readable explanation of the landlord's response.
  const getStatusMessage = (status: string) => {
    switch (status) {
      case 'Accepted':
        return 'Good news! The landlord has accepted your enquiry. You can contact the landlord for the next steps.';

      case 'Rejected':
        return 'The landlord has rejected this enquiry. You may continue searching for other available rooms.';

      default:
        return 'Your enquiry has been sent. Waiting for the landlord to respond.';
    }
  };

  // Display the date of an enquiry.
  const formatEnquiryDate = (createdAt?: Enquiry['createdAt']) => {
    if (!createdAt?.toDate) {
      return 'Date unavailable';
    }

    return createdAt.toDate().toLocaleString('en-ZA');
  };

  // Display one of the tenant's enquiries and its current status.
  const renderMyEnquiry = (item: Enquiry) => (
    <View key={item.id} style={styles.myEnquiryCard}>
      <View style={styles.enquiryTitleRow}>
        <View style={styles.enquiryTitleContainer}>
          <Text style={styles.enquiryRoomTitle}>
            {item.roomTitle || 'Room enquiry'}
          </Text>

          <Text style={styles.enquiryLandlord}>
            Landlord: {item.landlordName || 'Not provided'}
          </Text>
        </View>

        <View style={[styles.statusBadge, getStatusStyle(item.status)]}>
          <Text style={styles.statusText}>
            {item.status || 'Pending'}
          </Text>
        </View>
      </View>

      <View style={styles.enquiryDivider} />

      <Text style={styles.enquiryMessageHeading}>
        Your message
      </Text>

      <Text style={styles.enquiryMessage}>
        {item.message}
      </Text>

      <View style={styles.enquiryResponseBox}>
        <Text style={styles.enquiryResponseHeading}>
          Landlord's Response
        </Text>

        <Text style={styles.enquiryResponseText}>
          {getStatusMessage(item.status)}
        </Text>
      </View>

      {/* Show the landlord's proposed rent for tenant confirmation. */}
      {item.status === 'Accepted' &&
        item.rentalProposalStatus === 'AwaitingTenantConfirmation' && (
          <View style={styles.rentProposalBox}>
            <Text style={styles.rentProposalHeading}>
              Rental Amount Proposed
            </Text>

            <Text style={styles.rentProposalAmount}>
              R{Number(item.agreedMonthlyRent || 0).toLocaleString('en-ZA')} / month
            </Text>

            <Text style={styles.rentProposalDetail}>
              Find A Room commission (10%): R
              {(Number(item.agreedMonthlyRent || 0) * 0.10).toLocaleString('en-ZA', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </Text>

            <Text style={styles.rentProposalNotice}>
              Please review the proposed rent. Confirm only if you agree with the amount.
            </Text>

            <TouchableOpacity
              style={[
                styles.confirmRentButton,
                confirmingEnquiryId === item.id && styles.disabledButton,
              ]}
              onPress={() => confirmRentalAmount(item)}
              disabled={confirmingEnquiryId === item.id}
            >
              <Text style={styles.buttonText}>
                {confirmingEnquiryId === item.id
                  ? 'Confirming...'
                  : 'Confirm Rental Amount'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

      {/* Display the agreed amount and commission after confirmation. */}
      {item.rentalProposalStatus === 'Confirmed' && (
        <View style={styles.confirmedRentBox}>
          <Text style={styles.rentProposalHeading}>
            Rental Amount Confirmed
          </Text>

          <Text style={styles.rentProposalAmount}>
            R{Number(item.agreedMonthlyRent || 0).toLocaleString('en-ZA')} / month
          </Text>

          <Text style={styles.rentProposalDetail}>
            Find A Room commission (10%): R
            {Number(item.commissionAmount || 0).toLocaleString('en-ZA', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </Text>

          <Text style={styles.commissionPendingText}>
            Commission status: {item.commissionStatus || 'Pending'}
          </Text>
        </View>
      )}

      <Text style={styles.enquiryDate}>
        Sent: {formatEnquiryDate(item.createdAt)}
      </Text>
    </View>
  );

  // Display one room card.
  const renderRoom = ({ item }: { item: Room }) => (
    <View style={styles.roomCard}>
      {item.imageUrl ? (
        <Image
          source={{ uri: item.imageUrl }}
          style={styles.roomImage}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Text style={styles.houseEmoji}>🏠</Text>
          <Text style={styles.placeholderText}>
            Room photograph coming soon
          </Text>
        </View>
      )}

      <View style={styles.cardContent}>
        <View style={styles.titleRow}>
          <Text style={styles.roomTitle}>{item.title}</Text>

          <View style={styles.availableBadge}>
            <Text style={styles.availableText}>Available</Text>
          </View>
        </View>

        <Text style={styles.location}>
          📍 {item.location} {item.address ? `• ${item.address}` : ''}
        </Text>

        <Text style={styles.description}>
          {item.description}
        </Text>

        <View style={styles.divider} />

        <Text style={styles.price}>
          R{Number(item.price || 0).toLocaleString('en-ZA')}
          <Text style={styles.perMonth}> / month</Text>
        </Text>

        <Text style={styles.landlord}>
          Landlord: {item.landlordName || 'Not provided'}
        </Text>

        <TouchableOpacity
          style={styles.enquiryButton}
          onPress={() => openEnquiryForm(item)}
        >
          <Text style={styles.buttonText}>
            Send Enquiry
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.contactButton}
          onPress={() =>
            contactLandlord(item.landlordEmail, item.title)
          }
        >
          <Text style={styles.buttonText}>
            Contact Landlord by Email
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // This header appears above the room cards in the FlatList.
  // It contains the tenant's enquiries and their latest statuses.
  const renderListHeader = () => (
    <View>
      <View style={styles.header}>
        <Text style={styles.heading}>Find Your Room</Text>

        <Text style={styles.subtitle}>
          Discover affordable accommodation near you.
        </Text>
      </View>

      {/* Room search */}
      <View style={styles.searchContainer}>
        <Text style={styles.searchIcon}>🔍</Text>

        <TextInput
          style={styles.searchInput}
          placeholder="Search by room, area or address..."
          placeholderTextColor="#888888"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* Tenant's enquiries and landlord responses */}
      <View style={styles.myEnquiriesSection}>
        <View style={styles.myEnquiriesHeadingRow}>
          <Text style={styles.myEnquiriesHeading}>
            My Enquiries
          </Text>

          <View style={styles.enquiryCountBadge}>
            <Text style={styles.enquiryCountText}>
              {myEnquiries.length}
            </Text>
          </View>
        </View>

        <Text style={styles.myEnquiriesSubtitle}>
          Track the responses to your room enquiries.
        </Text>

        {enquiriesLoading ? (
          <ActivityIndicator
            size="small"
            color="#123B2A"
            style={styles.enquiriesLoader}
          />
        ) : myEnquiries.length === 0 ? (
          <View style={styles.noEnquiriesCard}>
            <Text style={styles.noEnquiriesEmoji}>📩</Text>

            <Text style={styles.noEnquiriesTitle}>
              No enquiries yet
            </Text>

            <Text style={styles.noEnquiriesText}>
              When you send an enquiry about a room, it will appear here.
            </Text>
          </View>
        ) : (
          myEnquiries.map(renderMyEnquiry)
        )}
      </View>

      <Text style={styles.resultsHeading}>
        Available Accommodation
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator
          size="large"
          color="#123B2A"
          style={styles.loader}
        />
      ) : errorMessage ? (
        <Text style={styles.emptyText}>
          {errorMessage}
        </Text>
      ) : (
        <FlatList
          data={filteredRooms}
          keyExtractor={(item) => item.id}
          renderItem={renderRoom}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={renderListHeader}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyEmoji}>🏠</Text>
              <Text style={styles.emptyTitle}>
                No rooms found
              </Text>
              <Text style={styles.emptyText}>
                Try another search or check again later.
              </Text>
            </View>
          }
        />
      )}

      {/* Tenant enquiry popup */}
      <Modal
        visible={selectedRoom !== null}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!sending) setSelectedRoom(null);
        }}
      >
        <View style={styles.modalBackground}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalHeading}>
                Send Room Enquiry
              </Text>

              <Text style={styles.modalRoomTitle}>
                {selectedRoom?.title}
              </Text>

              <Text style={styles.modalPrice}>
                R{Number(selectedRoom?.price || 0).toLocaleString('en-ZA')}
                {' / month'}
              </Text>

              <Text style={styles.inputLabel}>Your Full Name</Text>
              <TextInput
                style={styles.input}
                value={tenantName}
                onChangeText={setTenantName}
                placeholder="Enter your full name"
              />

              <Text style={styles.inputLabel}>Your Phone Number</Text>
              <TextInput
                style={styles.input}
                value={tenantPhone}
                onChangeText={setTenantPhone}
                placeholder="Enter your phone number"
                keyboardType="phone-pad"
              />

              <Text style={styles.inputLabel}>Your Message</Text>
              <TextInput
                style={[styles.input, styles.messageInput]}
                value={message}
                onChangeText={setMessage}
                placeholder="Write your enquiry"
                multiline
              />

              <TouchableOpacity
                style={[
                  styles.sendButton,
                  sending && styles.disabledButton,
                ]}
                onPress={submitEnquiry}
                disabled={sending}
              >
                <Text style={styles.buttonText}>
                  {sending ? 'Sending...' : 'Submit Enquiry'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setSelectedRoom(null)}
                disabled={sending}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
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
    backgroundColor: '#F4F7F5',
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  header: {
    marginBottom: 20,
  },
  heading: {
    fontSize: 27,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  subtitle: {
    fontSize: 14,
    color: '#777777',
    marginTop: 6,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 22,
    elevation: 2,
  },
  searchIcon: {
    fontSize: 19,
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    height: 52,
    fontSize: 14,
    color: '#222222',
  },
  myEnquiriesSection: {
    marginBottom: 25,
  },
  myEnquiriesHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  myEnquiriesHeading: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  enquiryCountBadge: {
    backgroundColor: '#E2F4E8',
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  enquiryCountText: {
    color: '#16803D',
    fontWeight: 'bold',
    fontSize: 13,
  },
  myEnquiriesSubtitle: {
    color: '#777777',
    fontSize: 13,
    marginTop: 5,
    marginBottom: 12,
  },
  enquiriesLoader: {
    marginVertical: 20,
  },
  noEnquiriesCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 22,
    alignItems: 'center',
    elevation: 2,
  },
  noEnquiriesEmoji: {
    fontSize: 32,
  },
  noEnquiriesTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 8,
  },
  noEnquiriesText: {
    color: '#777777',
    textAlign: 'center',
    fontSize: 13,
    marginTop: 7,
    lineHeight: 19,
  },
  myEnquiryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 15,
    marginBottom: 12,
    elevation: 2,
  },
  enquiryTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  enquiryTitleContainer: {
    flex: 1,
  },
  enquiryRoomTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  enquiryLandlord: {
    fontSize: 12,
    color: '#777777',
    marginTop: 5,
  },
  statusBadge: {
    borderRadius: 18,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  pendingBadge: {
    backgroundColor: '#FFF0D5',
  },
  acceptedBadge: {
    backgroundColor: '#DDF4E5',
  },
  rejectedBadge: {
    backgroundColor: '#FCE1E1',
  },
  statusText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#333333',
  },
  enquiryDivider: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 12,
  },
  enquiryMessageHeading: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  enquiryMessage: {
    fontSize: 13,
    color: '#555555',
    lineHeight: 19,
    marginTop: 5,
  },
  enquiryResponseBox: {
    backgroundColor: '#F1F6F2',
    borderRadius: 9,
    padding: 11,
    marginTop: 12,
  },
  enquiryResponseHeading: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  enquiryResponseText: {
    fontSize: 12,
    color: '#555555',
    lineHeight: 18,
    marginTop: 5,
  },
  enquiryDate: {
    fontSize: 11,
    color: '#888888',
    marginTop: 10,
  },

  // Styling for the landlord's proposed rental amount.
  rentProposalBox: {
    backgroundColor: '#FFF8E8',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#F0D99A',
  },
  confirmedRentBox: {
    backgroundColor: '#EAF6EE',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#B8DFC4',
  },
  rentProposalHeading: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  rentProposalAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#159447',
    marginTop: 7,
  },
  rentProposalDetail: {
    fontSize: 13,
    color: '#444444',
    marginTop: 7,
  },
  rentProposalNotice: {
    fontSize: 12,
    lineHeight: 18,
    color: '#66552A',
    marginTop: 8,
  },
  commissionPendingText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#8A5A00',
    marginTop: 8,
  },
  confirmRentButton: {
    backgroundColor: '#159447',
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 12,
  },
  resultsHeading: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 14,
  },
  listContent: {
    paddingBottom: 25,
  },
  roomCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    marginBottom: 20,
    overflow: 'hidden',
    elevation: 4,
  },
  roomImage: {
    width: '100%',
    height: 190,
    backgroundColor: '#E8EDE9',
  },
  imagePlaceholder: {
    height: 170,
    backgroundColor: '#E8EFEA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  houseEmoji: {
    fontSize: 55,
  },
  placeholderText: {
    color: '#64756A',
    fontSize: 13,
    marginTop: 8,
  },
  cardContent: {
    padding: 16,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  roomTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#123B2A',
    flexShrink: 1,
  },
  availableBadge: {
    backgroundColor: '#E2F4E8',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  availableText: {
    color: '#16803D',
    fontSize: 12,
    fontWeight: 'bold',
  },
  location: {
    color: '#666666',
    fontSize: 13,
    marginTop: 12,
  },
  description: {
    color: '#555555',
    fontSize: 14,
    marginTop: 10,
    lineHeight: 21,
  },
  divider: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 14,
  },
  price: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  perMonth: {
    fontSize: 13,
    fontWeight: 'normal',
    color: '#777777',
  },
  landlord: {
    fontSize: 13,
    color: '#666666',
    marginTop: 10,
  },
  enquiryButton: {
    backgroundColor: '#159447',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 16,
  },
  contactButton: {
    backgroundColor: '#123B2A',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  loader: {
    marginTop: 50,
  },
  emptyContainer: {
    alignItems: 'center',
    marginTop: 30,
  },
  emptyEmoji: {
    fontSize: 45,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 12,
  },
  emptyText: {
    fontSize: 14,
    color: '#777777',
    textAlign: 'center',
    marginTop: 10,
  },
  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    maxHeight: '90%',
  },
  modalHeading: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 12,
  },
  modalRoomTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  modalPrice: {
    color: '#159447',
    marginTop: 5,
    fontWeight: 'bold',
  },
  inputLabel: {
    fontWeight: '600',
    color: '#444444',
    marginBottom: 7,
    marginTop: 15,
  },
  input: {
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 9,
    padding: 12,
    backgroundColor: '#F8F8F8',
    color: '#222222',
  },
  messageInput: {
    minHeight: 110,
    textAlignVertical: 'top',
  },
  sendButton: {
    backgroundColor: '#159447',
    padding: 15,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 22,
  },
  disabledButton: {
    opacity: 0.6,
  },
  cancelButton: {
    padding: 14,
    alignItems: 'center',
  },
  cancelText: {
    color: '#555555',
    fontSize: 16,
  },
});