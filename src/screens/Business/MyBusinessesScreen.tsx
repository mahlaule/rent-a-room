
import React, { useEffect, useState } from 'react';

import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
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

export default function MyBusinessesScreen() {

  // Stores advertisements belonging to the logged-in owner.
  const [businesses, setBusinesses] = useState<Business[]>([]);

  // Controls the loading indicator.
  const [loading, setLoading] = useState(true);

  // Tracks which advertisement is being updated or deleted.
  const [processingId, setProcessingId] = useState<string | null>(null);

  // ==========================================
  // 1. LOAD THE OWNER'S BUSINESSES
  // ==========================================

  useEffect(() => {

    const currentUser = auth.currentUser;

    if (!currentUser) {
      setLoading(false);
      return;
    }

    // Only retrieve advertisements belonging to this owner.
    const businessesQuery = query(
      collection(db, 'businesses'),
      where('ownerId', '==', currentUser.uid)
    );

    // Listen for changes in the owner's advertisements.
    const unsubscribe = onSnapshot(
      businessesQuery,

      (snapshot) => {

        const businessData = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as Business[];

        setBusinesses(businessData);
        setLoading(false);
      },

      (error) => {
        console.log('My Businesses error:', error);

        Alert.alert(
          'Loading error',
          'Could not load your advertisements.'
        );

        setLoading(false);
      }
    );

    return () => unsubscribe();

  }, []);

  // ==========================================
  // 2. ACTIVATE OR DEACTIVATE AN ADVERTISEMENT
  // ==========================================

  const toggleBusinessStatus = async (business: Business) => {

    const newStatus =
      business.status === 'Active' ? 'Inactive' : 'Active';

    try {

      setProcessingId(business.id);

      // Update only the selected advertisement.
      await updateDoc(
        doc(db, 'businesses', business.id),
        {
          status: newStatus,
        }
      );

      Alert.alert(
        'Success',
        `Advertisement is now ${newStatus}.`
      );

    } catch (error) {

      console.log('Status update error:', error);

      Alert.alert(
        'Error',
        'Could not update advertisement status.'
      );

    } finally {
      setProcessingId(null);
    }
  };

  // ==========================================
  // 3. DELETE AN ADVERTISEMENT
  // ==========================================

  const confirmDelete = (business: Business) => {

    Alert.alert(
      'Delete Advertisement',

      `Are you sure you want to delete ${business.businessName}?`,

      [
        {
          text: 'Cancel',
          style: 'cancel',
        },

        {
          text: 'Delete',
          style: 'destructive',

          onPress: () => deleteBusiness(business),
        },
      ]
    );
  };

  const deleteBusiness = async (business: Business) => {

    try {

      setProcessingId(business.id);

      // Delete the selected advertisement from Firestore.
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
        'Could not delete your advertisement.'
      );

    } finally {
      setProcessingId(null);
    }
  };

  // ==========================================
  // 4. LOADING SCREEN
  // ==========================================

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#123B2A" />

        <Text style={styles.loadingText}>
          Loading your businesses...
        </Text>
      </View>
    );
  }

  // ==========================================
  // 5. MAIN DASHBOARD
  // ==========================================

  return (

    <View style={styles.container}>

      <Text style={styles.heading}>
        My Businesses
      </Text>

      <Text style={styles.subtitle}>
        Manage your business advertisements.
      </Text>

      {/* Advertisement summary */}
      <View style={styles.summaryCard}>

        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>
            {businesses.length}
          </Text>

          <Text style={styles.summaryLabel}>
            Total
          </Text>
        </View>

        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>
            {businesses.filter(
              (item) => item.status === 'Active'
            ).length}
          </Text>

          <Text style={styles.summaryLabel}>
            Active
          </Text>
        </View>

        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>
            {businesses.filter(
              (item) => item.status === 'Inactive'
            ).length}
          </Text>

          <Text style={styles.summaryLabel}>
            Inactive
          </Text>
        </View>

      </View>

      {/* Business advertisements */}
      <FlatList
        data={businesses}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}

        ListEmptyComponent={

          <View style={styles.emptyContainer}>

            <Text style={styles.emptyTitle}>
              No advertisements yet
            </Text>

            <Text style={styles.emptyText}>
              You have not registered any businesses.
              Your advertisements will appear here.
            </Text>

          </View>
        }

        renderItem={({ item }) => (

          <View style={styles.businessCard}>

            {/* Business photograph */}
            {item.imageUrl ? (

              <Image
                source={{ uri: item.imageUrl }}
                style={styles.businessImage}
              />

            ) : (

              <View style={styles.imagePlaceholder}>
                <Text style={styles.placeholderText}>
                  Business Image
                </Text>
              </View>

            )}

            <View style={styles.cardContent}>

              <Text style={styles.businessName}>
                {item.businessName}
              </Text>

              <Text style={styles.category}>
                {item.category}
              </Text>

              <Text style={styles.location}>
                Location: {item.location}
              </Text>

              <Text style={styles.phone}>
                Contact: {item.phone}
              </Text>

              {/* Advertisement status */}
              <View style={styles.statusRow}>

                <Text style={styles.statusLabel}>
                  Status:
                </Text>

                <Text
                  style={[
                    styles.status,
                    item.status === 'Active'
                      ? styles.activeStatus
                      : styles.inactiveStatus,
                  ]}
                >
                  {item.status}
                </Text>

              </View>

              {/* Activate / Deactivate button */}
              <TouchableOpacity
                style={styles.statusButton}
                disabled={processingId === item.id}
                onPress={() => toggleBusinessStatus(item)}
              >

                <Text style={styles.statusButtonText}>
                  {processingId === item.id
                    ? 'Please wait...'
                    : item.status === 'Active'
                      ? 'Deactivate Advertisement'
                      : 'Activate Advertisement'}
                </Text>

              </TouchableOpacity>

              {/* Delete button */}
              <TouchableOpacity
                style={styles.deleteButton}
                disabled={processingId === item.id}
                onPress={() => confirmDelete(item)}
              >

                <Text style={styles.deleteButtonText}>
                  Delete Advertisement
                </Text>

              </TouchableOpacity>

            </View>

          </View>
        )}
      />

    </View>
  );
}

// ==========================================
// 6. STYLES
// ==========================================

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
    paddingTop: 45,
  },

  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  loadingText: {
    marginTop: 12,
    color: '#123B2A',
  },

  heading: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
    marginHorizontal: 18,
  },

  subtitle: {
    fontSize: 14,
    color: '#777777',
    marginHorizontal: 18,
    marginTop: 5,
    marginBottom: 18,
  },

  summaryCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    padding: 18,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
    elevation: 2,
  },

  summaryItem: {
    alignItems: 'center',
  },

  summaryNumber: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  summaryLabel: {
    color: '#777777',
    fontSize: 12,
    marginTop: 4,
  },

  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 30,
  },

  businessCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    overflow: 'hidden',
    marginBottom: 18,
    elevation: 3,
  },

  businessImage: {
    width: '100%',
    height: 180,
    resizeMode: 'cover',
  },

  imagePlaceholder: {
    height: 150,
    backgroundColor: '#E5EAE6',
    justifyContent: 'center',
    alignItems: 'center',
  },

  placeholderText: {
    color: '#777777',
  },

  cardContent: {
    padding: 16,
  },

  businessName: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  category: {
    color: '#26734D',
    marginTop: 6,
  },

  location: {
    color: '#777777',
    marginTop: 9,
    fontSize: 13,
  },

  phone: {
    color: '#777777',
    marginTop: 6,
    fontSize: 13,
  },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },

  statusLabel: {
    color: '#333333',
    fontWeight: '600',
    marginRight: 8,
  },

  status: {
    fontWeight: 'bold',
  },

  activeStatus: {
    color: '#16834A',
  },

  inactiveStatus: {
    color: '#C62828',
  },

  statusButton: {
    backgroundColor: '#123B2A',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 14,
  },

  statusButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
  },

  deleteButton: {
    backgroundColor: '#FCE8E8',
    padding: 13,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 9,
  },

  deleteButtonText: {
    color: '#C62828',
    fontWeight: 'bold',
    fontSize: 13,
  },

  emptyContainer: {
    alignItems: 'center',
    padding: 35,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  emptyText: {
    color: '#777777',
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 21,
  },

});