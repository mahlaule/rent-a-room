
import React, { useEffect, useState } from 'react';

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

import { auth, db } from '../services/firebase';

// Information stored for each room in Firestore.
interface Room {
  id: string;
  title: string;
  description: string;
  price: number;
  location: string;
  address: string;
  status: 'Available' | 'Occupied';
  imageUrl?: string;
  ownerId: string;
  createdAt?: {
    toMillis?: () => number;
  } | null;
}

export default function MyListingsScreen() {
  // Stores all rooms belonging to the logged-in landlord.
  const [rooms, setRooms] = useState<Room[]>([]);

  // Controls the loading indicator.
  const [loading, setLoading] = useState(true);

  // Stores the room currently being edited.
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);

  // Editing form fields.
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editAddress, setEditAddress] = useState('');

  // Controls the save button loading state.
  const [saving, setSaving] = useState(false);

  // Listen for the logged-in landlord's room listings.
  useEffect(() => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      setRooms([]);
      setLoading(false);
      return;
    }

    // Only retrieve rooms posted by this landlord.
    const roomsQuery = query(
      collection(db, 'rooms'),
      where('ownerId', '==', currentUser.uid)
    );

    const unsubscribe = onSnapshot(
      roomsQuery,
      (snapshot) => {
        const userRooms: Room[] = snapshot.docs.map((roomDoc) => ({
          id: roomDoc.id,
          ...roomDoc.data(),
        })) as Room[];

        // Sort rooms from newest to oldest.
        userRooms.sort((a, b) => {
          const dateA = a.createdAt?.toMillis?.() ?? 0;
          const dateB = b.createdAt?.toMillis?.() ?? 0;

          return dateB - dateA;
        });

        setRooms(userRooms);
        setLoading(false);
      },
      (error) => {
        console.log('My listings error:', error);
        Alert.alert(
          'Error',
          'Unable to load your room listings. Please try again.'
        );
        setLoading(false);
      }
    );

    // Stop listening when the screen is unmounted.
    return unsubscribe;
  }, []);

  // Calculate the landlord's room statistics.
  const availableCount = rooms.filter(
    (room) => room.status === 'Available'
  ).length;

  const occupiedCount = rooms.filter(
    (room) => room.status === 'Occupied'
  ).length;

  // Change a room from Available to Occupied or vice versa.
  const handleToggleStatus = async (room: Room) => {
    const newStatus: 'Available' | 'Occupied' =
      room.status === 'Available' ? 'Occupied' : 'Available';

    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        status: newStatus,
      });

      Alert.alert('Success', `Room marked as ${newStatus}.`);
    } catch (error) {
      console.log('Status update error:', error);
      Alert.alert('Error', 'Unable to update room availability.');
    }
  };

  // Open the edit form with the existing room information.
  const handleOpenEdit = (room: Room) => {
    setSelectedRoom(room);

    setEditTitle(room.title || '');
    setEditDescription(room.description || '');
    setEditPrice(String(room.price ?? ''));
    setEditLocation(room.location || '');
    setEditAddress(room.address || '');
  };

  // Save changes to an existing room.
  const handleSaveEdit = async () => {
    if (!selectedRoom) {
      return;
    }

    // Check that all required fields are completed.
    if (
      !editTitle.trim() ||
      !editDescription.trim() ||
      !editPrice.trim() ||
      !editLocation.trim() ||
      !editAddress.trim()
    ) {
      Alert.alert('Missing information', 'Please complete all fields.');
      return;
    }

    // Make sure the rental price is valid.
    const numericPrice = Number(editPrice);

    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      Alert.alert('Invalid price', 'Please enter a valid rental amount.');
      return;
    }

    try {
      setSaving(true);

      // Update the room document in Firestore.
      await updateDoc(doc(db, 'rooms', selectedRoom.id), {
        title: editTitle.trim(),
        description: editDescription.trim(),
        price: numericPrice,
        location: editLocation.trim(),
        address: editAddress.trim(),
      });

      setSelectedRoom(null);

      Alert.alert('Success', 'Your room listing has been updated.');
    } catch (error) {
      console.log('Room editing error:', error);
      Alert.alert('Error', 'Unable to update this room.');
    } finally {
      setSaving(false);
    }
  };

  // Delete a room after asking the landlord for confirmation.
  const handleDeleteRoom = (room: Room) => {
    Alert.alert(
      'Delete Room',
      `Are you sure you want to delete "${room.title}"?`,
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
              await deleteDoc(doc(db, 'rooms', room.id));

              Alert.alert(
                'Deleted',
                'Your room listing has been deleted.'
              );
            } catch (error) {
              console.log('Room deletion error:', error);

              Alert.alert(
                'Error',
                'Unable to delete this room listing.'
              );
            }
          },
        },
      ]
    );
  };

  // Display loading screen while Firebase retrieves the rooms.
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#123B2A" />
        <Text style={styles.loadingText}>
          Loading your listings...
        </Text>
      </View>
    );
  }

  // Check that the landlord is signed in.
  if (!auth.currentUser) {
    return (
      <View style={styles.center}>
        <Text>Please sign in to view your listings.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Dashboard heading */}
        <Text style={styles.heading}>My Listings</Text>

        <Text style={styles.subtitle}>
          Manage the rooms you have advertised.
        </Text>

        {/* Room statistics */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>
              {rooms.length}
            </Text>
            <Text style={styles.statLabel}>Total Rooms</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statNumber, styles.greenText]}>
              {availableCount}
            </Text>
            <Text style={styles.statLabel}>Available</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statNumber, styles.orangeText]}>
              {occupiedCount}
            </Text>
            <Text style={styles.statLabel}>Occupied</Text>
          </View>
        </View>

        {/* Landlord's room listings */}
        <Text style={styles.sectionHeading}>
          Your Room Listings
        </Text>

        {rooms.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              No rooms posted yet
            </Text>

            <Text style={styles.emptyText}>
              Your room advertisements will appear here after you post them.
            </Text>
          </View>
        ) : (
          rooms.map((room) => (
            <View key={room.id} style={styles.roomCard}>

              {/* Room photo */}
              {room.imageUrl ? (
                <Image
                  source={{ uri: room.imageUrl }}
                  style={styles.roomImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.imagePlaceholder}>
                  <Text style={styles.placeholderText}>
                    No room photo available
                  </Text>
                </View>
              )}

              <View style={styles.roomDetails}>
                <Text style={styles.roomTitle}>
                  {room.title}
                </Text>

                <Text style={styles.price}>
                  R{Number(room.price).toLocaleString('en-ZA')} / month
                </Text>

                <Text style={styles.roomInfo}>
                  Location: {room.location}
                </Text>

                <Text style={styles.roomInfo}>
                  Address: {room.address}
                </Text>

                <Text style={styles.description}>
                  {room.description}
                </Text>

                {/* Availability status */}
                <Text
                  style={[
                    styles.status,
                    room.status === 'Available'
                      ? styles.available
                      : styles.occupied,
                  ]}
                >
                  {room.status}
                </Text>

                {/* Change availability */}
                <TouchableOpacity
                  style={styles.statusButton}
                  onPress={() => handleToggleStatus(room)}
                >
                  <Text style={styles.buttonText}>
                    Mark as{' '}
                    {room.status === 'Available'
                      ? 'Occupied'
                      : 'Available'}
                  </Text>
                </TouchableOpacity>

                {/* Edit and delete buttons */}
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.editButton}
                    onPress={() => handleOpenEdit(room)}
                  >
                    <Text style={styles.buttonText}>
                      Edit Room
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={() => handleDeleteRoom(room)}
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

      {/* Edit room popup */}
      <Modal
        visible={selectedRoom !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedRoom(null)}
      >
        <View style={styles.modalBackground}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalHeading}>
                Edit Room
              </Text>

              <Text style={styles.inputLabel}>Room Title</Text>
              <TextInput
                style={styles.input}
                value={editTitle}
                onChangeText={setEditTitle}
                placeholder="Enter room title"
              />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={editDescription}
                onChangeText={setEditDescription}
                placeholder="Describe the room"
                multiline
              />

              <Text style={styles.inputLabel}>Monthly Rent (R)</Text>
              <TextInput
                style={styles.input}
                value={editPrice}
                onChangeText={setEditPrice}
                keyboardType="numeric"
                placeholder="Enter monthly rent"
              />

              <Text style={styles.inputLabel}>Area</Text>
              <TextInput
                style={styles.input}
                value={editLocation}
                onChangeText={setEditLocation}
                placeholder="Enter area"
              />

              <Text style={styles.inputLabel}>Address</Text>
              <TextInput
                style={styles.input}
                value={editAddress}
                onChangeText={setEditAddress}
                placeholder="Enter street address"
              />

              {/* Save changes */}
              <TouchableOpacity
                style={[
                  styles.saveButton,
                  saving && styles.disabledButton,
                ]}
                onPress={handleSaveEdit}
                disabled={saving}
              >
                <Text style={styles.buttonText}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </Text>
              </TouchableOpacity>

              {/* Cancel editing */}
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setSelectedRoom(null)}
                disabled={saving}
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

// Screen styling.
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
  },

  content: {
    padding: 18,
    paddingBottom: 40,
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  loadingText: {
    marginTop: 10,
    color: '#555555',
  },

  heading: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  subtitle: {
    fontSize: 14,
    color: '#777777',
    marginTop: 6,
    marginBottom: 20,
  },

  statsContainer: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 25,
  },

  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: 'center',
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

  greenText: {
    color: '#159447',
  },

  orangeText: {
    color: '#D97706',
  },

  sectionHeading: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 15,
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    padding: 25,
    borderRadius: 14,
    alignItems: 'center',
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  emptyText: {
    color: '#777777',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },

  roomCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    marginBottom: 20,
    overflow: 'hidden',
    elevation: 3,
  },

  roomImage: {
    width: '100%',
    height: 190,
  },

  imagePlaceholder: {
    height: 150,
    backgroundColor: '#EEEEEE',
    justifyContent: 'center',
    alignItems: 'center',
  },

  placeholderText: {
    color: '#777777',
  },

  roomDetails: {
    padding: 15,
  },

  roomTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  price: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#159447',
    marginTop: 7,
  },

  roomInfo: {
    fontSize: 14,
    color: '#666666',
    marginTop: 7,
  },

  description: {
    color: '#555555',
    marginTop: 10,
    lineHeight: 20,
  },

  status: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    fontWeight: 'bold',
    overflow: 'hidden',
    marginTop: 12,
  },

  available: {
    backgroundColor: '#E1F5E8',
    color: '#159447',
  },

  occupied: {
    backgroundColor: '#FFF0D9',
    color: '#B76A00',
  },

  statusButton: {
    backgroundColor: '#123B2A',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 15,
  },

  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },

  editButton: {
    flex: 1,
    backgroundColor: '#2563EB',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
  },

  deleteButton: {
    flex: 1,
    backgroundColor: '#D71920',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
  },

  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    textAlign: 'center',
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
    marginBottom: 15,
  },

  inputLabel: {
    fontWeight: '600',
    color: '#444444',
    marginBottom: 7,
    marginTop: 12,
  },

  input: {
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 9,
    padding: 12,
    backgroundColor: '#F8F8F8',
    color: '#222222',
  },

  multilineInput: {
    minHeight: 90,
    textAlignVertical: 'top',
  },

  saveButton: {
    backgroundColor: '#159447',
    padding: 15,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 20,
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