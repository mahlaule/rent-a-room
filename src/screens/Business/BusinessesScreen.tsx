
import React, { useEffect, useMemo, useState } from 'react';

import {
  View,
  Text,
  TextInput,
  FlatList,
  Image,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';

import {
  collection,
  onSnapshot,
} from 'firebase/firestore';

import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';

import { db } from '../../services/firebase';

import type { Business } from '../../types/Business';

// Navigation routes used by the Business Directory.
type RootTabParamList = {
  Businesses: undefined;
  BusinessDetails: {
    business: Business;
  };
};

type Props = BottomTabScreenProps<
  RootTabParamList,
  'Businesses'
>;

// Categories available to customers.
const categories = [
  'All',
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

export default function BusinessesScreen({ navigation }: Props) {

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Listen for business advertisements in Firestore.
  useEffect(() => {
    const businessesRef = collection(db, 'businesses');

    const unsubscribe = onSnapshot(
      businessesRef,

      (snapshot) => {
        const businessData = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as Business[];

        setBusinesses(businessData);
        setError('');
        setLoading(false);
      },

      (firebaseError) => {
        console.log('Business loading error:', firebaseError);

        setError('Could not load businesses. Please try again.');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Search and filter active advertisements.
  const filteredBusinesses = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    return businesses
      .filter((business) => business.status === 'Active')

      .filter((business) => {
        if (selectedCategory === 'All') {
          return true;
        }

        return business.category === selectedCategory;
      })

      .filter((business) => {
        const name = business.businessName?.toLowerCase() ?? '';
        const location = business.location?.toLowerCase() ?? '';
        const category = business.category?.toLowerCase() ?? '';
        const description = business.description?.toLowerCase() ?? '';

        return (
          name.includes(searchText) ||
          location.includes(searchText) ||
          category.includes(searchText) ||
          description.includes(searchText)
        );
      })

      // Sponsored advertisements appear first.
      .sort((a, b) => {
        return (
          Number(b.isSponsored === true) -
          Number(a.isSponsored === true)
        );
      });
  }, [businesses, search, selectedCategory]);

  // Show loading indicator while Firebase retrieves businesses.
  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#123B2A" />

        <Text style={styles.loadingText}>
          Loading businesses...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>

      <Text style={styles.heading}>
        Local Businesses
      </Text>

      <Text style={styles.subtitle}>
        Discover businesses and services near you.
      </Text>

      {/* Search businesses by name, location or category. */}
      <TextInput
        style={styles.searchInput}
        placeholder="Search businesses or locations..."
        placeholderTextColor="#888888"
        value={search}
        onChangeText={setSearch}
      />

      {/* Business category filters. */}
      <FlatList
        horizontal
        data={categories}
        keyExtractor={(item) => item}
        showsHorizontalScrollIndicator={false}
        style={styles.categoryFlatList}
        contentContainerStyle={styles.categoryList}
        renderItem={({ item }) => {
          const selected = selectedCategory === item;

          return (
            <TouchableOpacity
              style={[
                styles.categoryButton,
                selected && styles.selectedCategory,
              ]}
              onPress={() => setSelectedCategory(item)}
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
        }}
      />

      {error !== '' && (
        <Text style={styles.errorText}>
          {error}
        </Text>
      )}

      <Text style={styles.resultsText}>
        {filteredBusinesses.length} businesses found
      </Text>

      {/* Display business advertisements. */}
      <FlatList
        data={filteredBusinesses}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.businessList}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>
              No businesses found
            </Text>

            <Text style={styles.emptyText}>
              Check back later for local businesses.
            </Text>
          </View>
        }
        renderItem={({ item }) => (

          // Tapping a card opens its Business Details page.
          <TouchableOpacity
            style={styles.businessCard}
            activeOpacity={0.85}
            onPress={() => {
              navigation.navigate('BusinessDetails', {
                business: item,
              });
            }}
          >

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

              <View style={styles.titleRow}>
                <Text style={styles.businessName}>
                  {item.businessName}
                </Text>

                {item.isSponsored && (
                  <Text style={styles.sponsoredBadge}>
                    Sponsored
                  </Text>
                )}
              </View>

              <Text style={styles.categoryLabel}>
                {item.category}
              </Text>

              <Text style={styles.location}>
                📍 {item.location}
              </Text>

              <Text style={styles.description}>
                {item.description}
              </Text>

              <Text style={styles.contactLabel}>
                Contact: {item.phone}
              </Text>

              <Text style={styles.viewDetails}>
                View Business Details →
              </Text>

            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

// Screen styling.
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
    fontSize: 14,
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

  searchInput: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 18,
    paddingHorizontal: 15,
    paddingVertical: 14,
    borderRadius: 12,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },

  categoryFlatList: {
    flexGrow: 0,
    height: 65,
    marginTop: 10,
  },

  categoryList: {
    paddingHorizontal: 18,
    alignItems: 'center',
  },

  categoryButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 25,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },

  selectedCategory: {
    backgroundColor: '#123B2A',
    borderColor: '#123B2A',
  },

  categoryText: {
    color: '#333333',
    fontSize: 13,
  },

  selectedCategoryText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  resultsText: {
    fontSize: 13,
    color: '#777777',
    marginHorizontal: 18,
    marginBottom: 12,
  },

  businessList: {
    paddingHorizontal: 16,
    paddingBottom: 30,
  },

  businessCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 18,
    overflow: 'hidden',
    elevation: 3,
  },

  businessImage: {
    width: '100%',
    height: 185,
    resizeMode: 'cover',
  },

  imagePlaceholder: {
    height: 185,
    backgroundColor: '#E5EAE6',
    justifyContent: 'center',
    alignItems: 'center',
  },

  placeholderText: {
    color: '#777777',
    fontSize: 14,
  },

  cardContent: {
    padding: 15,
  },

  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  businessName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#123B2A',
    flex: 1,
  },

  sponsoredBadge: {
    backgroundColor: '#FFF0C2',
    color: '#8A5A00',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    fontSize: 10,
    fontWeight: 'bold',
    overflow: 'hidden',
  },

  categoryLabel: {
    color: '#26734D',
    fontSize: 13,
    marginTop: 7,
  },

  location: {
    color: '#777777',
    fontSize: 13,
    marginTop: 8,
  },

  description: {
    color: '#444444',
    fontSize: 14,
    marginTop: 10,
    lineHeight: 21,
  },

  contactLabel: {
    color: '#123B2A',
    fontWeight: '600',
    marginTop: 12,
  },

  viewDetails: {
    color: '#26734D',
    fontWeight: 'bold',
    fontSize: 13,
    marginTop: 14,
  },

  emptyContainer: {
    alignItems: 'center',
    padding: 35,
  },

  emptyTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  emptyText: {
    color: '#777777',
    marginTop: 8,
    textAlign: 'center',
  },

  errorText: {
    color: '#C62828',
    marginHorizontal: 18,
    marginBottom: 10,
  },
});
