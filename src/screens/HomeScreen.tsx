
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  ActivityIndicator,
} from 'react-native';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';

// The two sections users can browse from the Home screen.
type Category = 'Rooms' | 'Businesses';

// Room data stored in the Firestore "rooms" collection.
interface Room {
  id: string;
  title: string;
  description: string;
  price: number;
  location: string;
  address: string;
  status: string;
  landlordName: string;
  imageUrl?: string;
}

// Business data stored in the Firestore "businesses" collection.
interface Business {
  id: string;
  businessName: string;
  category: string;
  description: string;
  location: string;
  address: string;
  phone: string;
  whatsapp: string;
  imageUrl?: string;
  ownerId: string;
  status: string;
  isSponsored?: boolean;
}

export default function HomeScreen() {
  // Stores the text entered into the search bar.
  const [search, setSearch] = useState('');

  // Controls whether the Home screen shows rooms or businesses.
  const [category, setCategory] = useState<Category>('Rooms');

  // Stores the selected area for room filtering.
  const [location, setLocation] = useState('All Areas');

  // Stores room and business records received from Firebase.
  const [rooms, setRooms] = useState<Room[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);

  // Separate loading and error states for both collections.
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [businessesLoading, setBusinessesLoading] = useState(true);
  const [roomsError, setRoomsError] = useState('');
  const [businessesError, setBusinessesError] = useState('');

  // Available areas in the Gauteng marketplace.
  const areas = ['All Areas', 'Soweto', 'Tembisa', 'Alexandra'];

  // Listen for room listings in Firestore in real time.
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'rooms'),
      (snapshot) => {
        const roomList: Room[] = snapshot.docs.map((document) => ({
          id: document.id,
          ...(document.data() as Omit<Room, 'id'>),
        }));

        setRooms(roomList);
        setRoomsLoading(false);
        setRoomsError('');
      },
      (error) => {
        console.log('Home screen rooms error:', error);
        setRoomsError('Unable to load rooms. Please try again.');
        setRoomsLoading(false);
      }
    );

    // Unsubscribe when this screen is unmounted.
    return unsubscribe;
  }, []);

  // Listen for business advertisements in Firestore.
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'businesses'),
      (snapshot) => {
        const businessList: Business[] = snapshot.docs.map((document) => ({
          id: document.id,
          ...(document.data() as Omit<Business, 'id'>),
        }));

        setBusinesses(businessList);
        setBusinessesLoading(false);
        setBusinessesError('');
      },
      (error) => {
        console.log('Home screen businesses error:', error);
        setBusinessesError(
          'Unable to load business advertisements. Please try again.'
        );
        setBusinessesLoading(false);
      }
    );

    // Stop the Firebase listener when the screen is removed.
    return unsubscribe;
  }, []);

  // Only show available rooms matching the search and selected area.
  const filteredRooms = rooms.filter((room) => {
    const searchText = search.trim().toLowerCase();

    const matchesSearch =
      (room.title || '').toLowerCase().includes(searchText) ||
      (room.location || '').toLowerCase().includes(searchText) ||
      (room.address || '').toLowerCase().includes(searchText) ||
      (room.description || '').toLowerCase().includes(searchText);

    const matchesLocation =
      location === 'All Areas' ||
      (room.location || '').toLowerCase() === location.toLowerCase();

    return (
      (room.status || '').toLowerCase() === 'available' &&
      matchesSearch &&
      matchesLocation
    );
  });

  // Only show active business advertisements to the public.
  const filteredBusinesses = businesses.filter((business) => {
    const searchText = search.trim().toLowerCase();

    const matchesSearch =
      (business.businessName || '').toLowerCase().includes(searchText) ||
      (business.category || '').toLowerCase().includes(searchText) ||
      (business.description || '').toLowerCase().includes(searchText) ||
      (business.location || '').toLowerCase().includes(searchText) ||
      (business.address || '').toLowerCase().includes(searchText);

    return (
      (business.status || '').toLowerCase() === 'active' &&
      matchesSearch
    );
  });

  // Display one room advertisement.
  const renderRoom = (room: Room) => (
    <View key={room.id} style={styles.listingCard}>
      {room.imageUrl ? (
        <Image
          source={{ uri: room.imageUrl }}
          style={styles.listingImage}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Text style={styles.placeholderIcon}>🏠</Text>
          <Text style={styles.placeholderText}>
            Room photo coming soon
          </Text>
        </View>
      )}

      <View style={styles.listingContent}>
        <View style={styles.titleRow}>
          <Text style={styles.listingTitle}>
            {room.title || 'Room for rent'}
          </Text>
          <Text style={styles.activeBadge}>Available</Text>
        </View>

        <Text style={styles.listingLocation}>
          📍 {room.location || 'Location not provided'}
          {room.address ? ` • ${room.address}` : ''}
        </Text>

        <Text style={styles.roomPrice}>
          R{Number(room.price || 0).toLocaleString('en-ZA')}
          <Text style={styles.monthText}> / month</Text>
        </Text>

        <Text style={styles.detailText}>
          Landlord: {room.landlordName || 'Not provided'}
        </Text>

        {!!room.description && (
          <Text style={styles.detailText}>{room.description}</Text>
        )}
      </View>
    </View>
  );

  // Display one business advertisement with its uploaded photograph.
  const renderBusiness = (business: Business) => (
    <View key={business.id} style={styles.listingCard}>
      {business.imageUrl ? (
        <Image
          source={{ uri: business.imageUrl }}
          style={styles.listingImage}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Text style={styles.placeholderIcon}>🏪</Text>
          <Text style={styles.placeholderText}>
            Business photo coming soon
          </Text>
        </View>
      )}

      <View style={styles.listingContent}>
        <View style={styles.titleRow}>
          <Text style={styles.listingTitle}>
            {business.businessName || 'Local business'}
          </Text>
          <Text style={styles.activeBadge}>Active</Text>
        </View>

        {!!business.category && (
          <Text style={styles.businessCategory}>
            {business.category}
          </Text>
        )}

        <Text style={styles.listingLocation}>
          📍 {business.location || 'Location not provided'}
        </Text>

        {!!business.address && (
          <Text style={styles.detailText}>
            Address: {business.address}
          </Text>
        )}

        {!!business.description && (
          <Text style={styles.businessDescription}>
            {business.description}
          </Text>
        )}

        {!!business.phone && (
          <Text style={styles.contactText}>
            Contact: {business.phone}
          </Text>
        )}
      </View>
    </View>
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Main welcome header. */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={styles.logo}>FIND A ROOM</Text>
          <Text style={styles.headerIcon}>🏠</Text>
        </View>

        <Text style={styles.welcomeTitle}>
          Find your next home.
        </Text>

        <Text style={styles.subtitle}>
          Affordable rooms and local businesses near you.
        </Text>
      </View>

      {/* Search applies to the selected category. */}
      <View style={styles.searchContainer}>
        <Text style={styles.searchIcon}>🔍</Text>

        <TextInput
          style={styles.search}
          placeholder="Search rooms, areas or businesses..."
          placeholderTextColor="#888888"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* Switch between room listings and businesses. */}
      <View style={styles.categoryContainer}>
        <TouchableOpacity
          style={[
            styles.categoryButton,
            category === 'Rooms' && styles.activeCategory,
          ]}
          onPress={() => setCategory('Rooms')}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.categoryText,
              category === 'Rooms' && styles.activeCategoryText,
            ]}
          >
            🏠 Rooms
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.categoryButton,
            category === 'Businesses' && styles.activeCategory,
          ]}
          onPress={() => setCategory('Businesses')}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.categoryText,
              category === 'Businesses' && styles.activeCategoryText,
            ]}
          >
            🏪 Businesses
          </Text>
        </TouchableOpacity>
      </View>

      {category === 'Rooms' ? (
        <>
          {/* Area filters for room listings. */}
          <Text style={styles.sectionTitle}>
            Explore popular areas
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.areaScroll}
          >
            {areas.map((area) => (
              <TouchableOpacity
                key={area}
                style={[
                  styles.areaButton,
                  location === area && styles.activeArea,
                ]}
                onPress={() => setLocation(area)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.areaText,
                    location === area && styles.activeAreaText,
                  ]}
                >
                  {area}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>
                Available rooms
              </Text>
              <Text style={styles.sectionSubtitle}>
                Find accommodation in your area.
              </Text>
            </View>

            <Text style={styles.resultCount}>
              {filteredRooms.length} found
            </Text>
          </View>

          {roomsLoading ? (
            <ActivityIndicator
              size="large"
              color="#123B2A"
              style={styles.loader}
            />
          ) : roomsError ? (
            <Text style={styles.emptyText}>{roomsError}</Text>
          ) : filteredRooms.length > 0 ? (
            filteredRooms.map(renderRoom)
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.placeholderIcon}>🏠</Text>
              <Text style={styles.emptyTitle}>
                No rooms available
              </Text>
              <Text style={styles.emptyText}>
                Try another area or search for something else.
              </Text>
            </View>
          )}
        </>
      ) : (
        <>
          {/* Active business advertisements loaded from Firestore. */}
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>
                Discover local businesses
              </Text>
              <Text style={styles.sectionSubtitle}>
                Services and businesses advertising on Find A Room.
              </Text>
            </View>

            <Text style={styles.resultCount}>
              {filteredBusinesses.length} found
            </Text>
          </View>

          {businessesLoading ? (
            <ActivityIndicator
              size="large"
              color="#123B2A"
              style={styles.loader}
            />
          ) : businessesError ? (
            <Text style={styles.emptyText}>
              {businessesError}
            </Text>
          ) : filteredBusinesses.length > 0 ? (
            filteredBusinesses.map(renderBusiness)
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.placeholderIcon}>🏪</Text>
              <Text style={styles.emptyTitle}>
                No businesses found
              </Text>
              <Text style={styles.emptyText}>
                Active business advertisements will appear here.
                Try a different search.
              </Text>
            </View>
          )}
        </>
      )}

      {/* Advertising message below the browsing section. */}
      <View style={styles.advertisingCard}>
        <Text style={styles.advertisingTitle}>
          Own a local business?
        </Text>
        <Text style={styles.advertisingDescription}>
          Promote your business and connect with customers in your area.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7F5',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 35,
  },
  header: {
    backgroundColor: '#123B2A',
    padding: 22,
    borderRadius: 20,
    marginTop: 12,
    marginBottom: 20,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logo: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: 'bold',
  },
  headerIcon: {
    fontSize: 27,
  },
  welcomeTitle: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: 'bold',
    marginTop: 18,
  },
  subtitle: {
    color: '#DCE9DF',
    fontSize: 13,
    marginTop: 7,
    lineHeight: 20,
  },
  searchContainer: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 13,
    elevation: 2,
    marginBottom: 20,
  },
  searchIcon: {
    fontSize: 19,
    marginRight: 10,
  },
  search: {
    flex: 1,
    height: 52,
    color: '#222222',
    fontSize: 14,
  },
  categoryContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  categoryButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E0E7E2',
  },
  activeCategory: {
    backgroundColor: '#123B2A',
    borderColor: '#123B2A',
  },
  categoryText: {
    color: '#123B2A',
    fontWeight: 'bold',
    fontSize: 14,
  },
  activeCategoryText: {
    color: '#FFFFFF',
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  areaScroll: {
    marginTop: 14,
    marginBottom: 24,
  },
  areaButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 17,
    paddingVertical: 11,
    marginRight: 9,
    borderWidth: 1,
    borderColor: '#DCE5DE',
  },
  activeArea: {
    backgroundColor: '#123B2A',
    borderColor: '#123B2A',
  },
  areaText: {
    color: '#123B2A',
    fontWeight: '600',
    fontSize: 13,
  },
  activeAreaText: {
    color: '#FFFFFF',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
    gap: 8,
  },
  sectionSubtitle: {
    color: '#777777',
    fontSize: 12,
    marginTop: 5,
  },
  resultCount: {
    color: '#123B2A',
    fontSize: 12,
    fontWeight: 'bold',
  },
  listingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    overflow: 'hidden',
    marginBottom: 18,
    elevation: 3,
  },
  listingImage: {
    width: '100%',
    height: 180,
    backgroundColor: '#E8EFEA',
  },
  imagePlaceholder: {
    height: 150,
    backgroundColor: '#E8EFEA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderIcon: {
    fontSize: 48,
  },
  placeholderText: {
    color: '#66756B',
    fontSize: 12,
    marginTop: 8,
  },
  listingContent: {
    padding: 16,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  listingTitle: {
    color: '#123B2A',
    fontSize: 18,
    fontWeight: 'bold',
    flexShrink: 1,
  },
  activeBadge: {
    backgroundColor: '#E2F4E8',
    color: '#16803D',
    fontSize: 11,
    fontWeight: 'bold',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    overflow: 'hidden',
  },
  listingLocation: {
    color: '#666666',
    fontSize: 13,
    marginTop: 12,
  },
  roomPrice: {
    color: '#123B2A',
    fontSize: 21,
    fontWeight: 'bold',
    marginTop: 15,
  },
  monthText: {
    color: '#777777',
    fontSize: 12,
    fontWeight: 'normal',
  },
  detailText: {
    color: '#777777',
    fontSize: 12,
    marginTop: 9,
  },
  businessCategory: {
    color: '#39704D',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
  },
  businessDescription: {
    color: '#555555',
    fontSize: 13,
    marginTop: 10,
    lineHeight: 20,
  },
  contactText: {
    color: '#123B2A',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 13,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    padding: 25,
    borderRadius: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  emptyTitle: {
    color: '#123B2A',
    fontSize: 17,
    fontWeight: 'bold',
    marginTop: 12,
    textAlign: 'center',
  },
  emptyText: {
    color: '#777777',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
  },
  loader: {
    marginTop: 35,
  },
  advertisingCard: {
    backgroundColor: '#E5EFE8',
    padding: 20,
    borderRadius: 15,
    marginTop: 15,
  },
  advertisingTitle: {
    color: '#123B2A',
    fontSize: 17,
    fontWeight: 'bold',
  },
  advertisingDescription: {
    color: '#53675A',
    fontSize: 13,
    marginTop: 8,
    lineHeight: 20,
  },
});