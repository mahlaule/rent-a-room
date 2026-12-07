
import React, { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  createBottomTabNavigator,
  BottomTabScreenProps,
} from '@react-navigation/bottom-tabs';

import { Ionicons } from '@expo/vector-icons';
import { doc, onSnapshot } from 'firebase/firestore';

// Main application screens
import HomeScreen from '../screens/HomeScreen';
import FindRoomsScreen from '../screens/FindRoomsScreen';
import AccountScreen from '../screens/AccountScreen';

// Landlord screens
import AddRoomScreen from '../screens/AddRoomScreen';
import MyListingsScreen from '../screens/MyListingsScreen';
import LandlordEnquiriesScreen from '../screens/LandlordEnquiriesScreen';
import LandlordCommissionScreen from '../screens/LandlordCommissionScreen';

// Business screens
import BusinessesScreen from '../screens/Business/BusinessesScreen';
import BusinessDetailsScreen from '../screens/Business/BusinessDetailsScreen';
import AddBusinessScreen from '../screens/Business/AddBusinessScreen';
import MyBusinessListingsScreen from '../screens/Business/MyBusinessListingsScreen';

// Business type
import type { Business } from '../types/Business';

// Administrator screens
import AdminDashboardScreen from '../screens/AdminDashboardScreen';
import AdminUsersScreen from '../screens/AdminUsersScreen';
import AdminUserDetailsScreen from '../screens/AdminUserDetailsScreen';
import AdminBusinessAdsScreen from '../screens/AdminBusinessAdsScreen';

// Firebase configuration
import { auth, db } from '../services/firebase';

// ----------------------------------------------------
// NAVIGATION TYPES
// ----------------------------------------------------

type UserRole =
  | 'Tenant'
  | 'Landlord'
  | 'Business Owner'
  | 'Admin';

type AdminUserProfile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  createdAt: unknown;
};

type RootTabParamList = {
  Home: undefined;
  FindRooms: undefined;
  Businesses: undefined;

  // Customer-facing business details.
  BusinessDetails: {
    business: Business;
  };

  Manage: undefined;

  // Landlord screens
  MyListings: undefined;
  LandlordEnquiries: undefined;
  LandlordCommission: undefined;
  AddRoom: undefined;

  // Business Owner screens
  MyBusinessListings: undefined;
  AddBusiness: undefined;

  // Administrator screens
  AdminDashboard: undefined;
  AdminUsers: undefined;
  AdminUserDetails: {
    user: AdminUserProfile;
  };
  AdminBusinessAds: undefined;

  // Account screen
  Account: undefined;
};

type AppNavigatorProps = {
  uid?: string;
};

type ManageScreenProps = BottomTabScreenProps<
  RootTabParamList,
  'Manage'
> & {
  userRole: UserRole;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

// ----------------------------------------------------
// MANAGE SCREEN
// ----------------------------------------------------

function ManageScreen({
  navigation,
  userRole,
}: ManageScreenProps) {

  // Reusable management option card.
  const renderManageOption = (
    title: string,
    description: string,
    icon: keyof typeof Ionicons.glyphMap,
    onPress: () => void,
  ) => (
    <Pressable
      key={title}
      style={({ pressed }) => [
        styles.manageCard,
        pressed && styles.cardPressed,
      ]}
      onPress={onPress}
    >
      <View style={styles.manageIconContainer}>
        <Ionicons
          name={icon}
          size={25}
          color="#123B2A"
        />
      </View>

      <View style={styles.manageTextContainer}>
        <Text style={styles.manageTitle}>
          {title}
        </Text>

        <Text style={styles.manageDescription}>
          {description}
        </Text>
      </View>

      <Ionicons
        name="chevron-forward"
        size={21}
        color="#888888"
      />
    </Pressable>
  );

  return (
    <ScrollView
      style={styles.manageContainer}
      contentContainerStyle={styles.manageContent}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.manageHeading}>
        Manage Your Account
      </Text>

      <Text style={styles.manageSubtitle}>
        Access your management tools below.
      </Text>

      {/* LANDLORD MANAGEMENT */}
      {userRole === 'Landlord' && (
        <>
          <Text style={styles.sectionHeading}>
            Landlord Tools
          </Text>

          {renderManageOption(
            'My Listings',
            'View and manage your room advertisements.',
            'list-outline',
            () => navigation.navigate('MyListings'),
          )}

          {renderManageOption(
            'Tenant Enquiries',
            'View and respond to tenant enquiries.',
            'mail-outline',
            () => navigation.navigate('LandlordEnquiries'),
          )}

          {renderManageOption(
            'Commission',
            'Monitor your rental commission records.',
            'wallet-outline',
            () => navigation.navigate('LandlordCommission'),
          )}

          {renderManageOption(
            'Add Room',
            'Advertise a room for rent.',
            'add-circle-outline',
            () => navigation.navigate('AddRoom'),
          )}
        </>
      )}

      {/* BUSINESS OWNER MANAGEMENT */}
      {userRole === 'Business Owner' && (
        <>
          <Text style={styles.sectionHeading}>
            Business Tools
          </Text>

          {renderManageOption(
            'My Businesses',
            'Manage your business advertisements.',
            'briefcase-outline',
            () => navigation.navigate('MyBusinessListings'),
          )}

          {renderManageOption(
            'Advertise',
            'Create a new business advertisement.',
            'add-circle-outline',
            () => navigation.navigate('AddBusiness'),
          )}
        </>
      )}

      {/* ADMIN MANAGEMENT */}
      {userRole === 'Admin' && (
        <>
          <Text style={styles.sectionHeading}>
            Administrator Tools
          </Text>

          {renderManageOption(
            'Admin Dashboard',
            'View platform statistics and commission records.',
            'shield-checkmark-outline',
            () => navigation.navigate('AdminDashboard'),
          )}

          {renderManageOption(
            'User Management',
            'View, search and manage registered users.',
            'people-outline',
            () => navigation.navigate('AdminUsers'),
          )}

          {renderManageOption(
            'Business Advertisements',
            'Review advertisements and monitor payment records.',
            'business-outline',
            () => navigation.navigate('AdminBusinessAds'),
          )}
        </>
      )}
    </ScrollView>
  );
}

// ----------------------------------------------------
// MAIN APP NAVIGATOR
// ----------------------------------------------------

export default function AppNavigator({
  uid,
}: AppNavigatorProps) {

  // Get the currently authenticated Firebase user.
  const currentUserId = uid ?? auth.currentUser?.uid;

  // Store the role retrieved from Firestore.
  const [userRole, setUserRole] = useState<UserRole | null>(null);

  // Control the loading screen.
  const [loading, setLoading] = useState(true);

  useEffect(() => {

    if (!currentUserId) {
      setUserRole(null);
      setLoading(false);
      return;
    }

    // Reference to the current user's Firestore document.
    const userRef = doc(db, 'users', currentUserId);

    // Listen for changes to the user's profile.
    const unsubscribe = onSnapshot(
      userRef,

      (snapshot) => {

        if (snapshot.exists()) {
          const role = snapshot.data().role;

          if (
            role === 'Tenant' ||
            role === 'Landlord' ||
            role === 'Business Owner' ||
            role === 'Admin'
          ) {
            setUserRole(role);
          } else {
            setUserRole(null);
          }

        } else {
          setUserRole(null);
        }

        setLoading(false);
      },

      (error) => {
        console.log('Error loading user role:', error);
        setUserRole(null);
        setLoading(false);
      },
    );

    // Stop listening when this component is removed.
    return () => unsubscribe();

  }, [currentUserId]);

  // Identify the account type.
  const isLandlord = userRole === 'Landlord';
  const isBusinessOwner = userRole === 'Business Owner';
  const isAdmin = userRole === 'Admin';

  // Display loading while Firebase retrieves the role.
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color="#123B2A"
        />

        <Text style={styles.loadingText}>
          Loading your account...
        </Text>
      </View>
    );
  }

  // Prevent users with an unknown role from accessing the app.
  if (!userRole) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorTitle}>
          Account profile unavailable
        </Text>

        <Text style={styles.errorDescription}>
          Please log out and log in again.
        </Text>
      </View>
    );
  }

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,

        tabBarActiveTintColor: '#123B2A',
        tabBarInactiveTintColor: '#888888',

        tabBarStyle: {
          height: 65,
          paddingBottom: 7,
          paddingTop: 5,
        },

        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '500',
        },
      }}
    >

      {/* 1. HOME */}
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="home-outline"
              size={size}
              color={color}
            />
          ),
        }}
      />

      {/* 2. FIND ROOMS */}
      <Tab.Screen
        name="FindRooms"
        component={FindRoomsScreen}
        options={{
          title: 'Find Rooms',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="bed-outline"
              size={size}
              color={color}
            />
          ),
        }}
      />

      {/* 3. BUSINESSES */}
      <Tab.Screen
        name="Businesses"
        component={BusinessesScreen}
        options={{
          title: 'Businesses',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="business-outline"
              size={size}
              color={color}
            />
          ),
        }}
      />

      {/* BUSINESS DETAILS - HIDDEN FROM BOTTOM TABS */}
      <Tab.Screen
        name="BusinessDetails"
        component={BusinessDetailsScreen}
        options={{
          headerShown: false,
          tabBarButton: () => null,
          tabBarItemStyle: {
            display: 'none',
          },
        }}
      />

      {/* 4. MANAGE */}
      {(isLandlord || isBusinessOwner || isAdmin) && (
        <Tab.Screen
          name="Manage"
          options={{
            title: 'Manage',
            tabBarIcon: ({ color, size }) => (
              <Ionicons
                name="grid-outline"
                size={size}
                color={color}
              />
            ),
          }}
        >
          {(screenProps) => (
            <ManageScreen
              {...screenProps}
              userRole={userRole}
            />
          )}
        </Tab.Screen>
      )}

      {/* LANDLORD SCREENS - HIDDEN FROM BOTTOM TABS */}
      {isLandlord && (
        <>
          <Tab.Screen
            name="MyListings"
            component={MyListingsScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />

          <Tab.Screen
            name="LandlordEnquiries"
            component={LandlordEnquiriesScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />

          <Tab.Screen
            name="LandlordCommission"
            component={LandlordCommissionScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />

          <Tab.Screen
            name="AddRoom"
            component={AddRoomScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />
        </>
      )}

      {/* BUSINESS OWNER SCREENS - HIDDEN FROM BOTTOM TABS */}
      {isBusinessOwner && (
        <>
          <Tab.Screen
            name="MyBusinessListings"
            component={MyBusinessListingsScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />

          <Tab.Screen
            name="AddBusiness"
            component={AddBusinessScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />
        </>
      )}

      {/* ADMIN SCREENS - HIDDEN FROM BOTTOM TABS */}
      {isAdmin && (
        <>
          <Tab.Screen
            name="AdminDashboard"
            component={AdminDashboardScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />

          <Tab.Screen
            name="AdminUsers"
            component={AdminUsersScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />

          <Tab.Screen
            name="AdminUserDetails"
            component={AdminUserDetailsScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />

          {/* ADMIN BUSINESS ADVERTISEMENT MANAGEMENT */}
          <Tab.Screen
            name="AdminBusinessAds"
            component={AdminBusinessAdsScreen}
            options={{
              headerShown: false,
              tabBarButton: () => null,
              tabBarItemStyle: {
                display: 'none',
              },
            }}
          />
        </>
      )}

      {/* 5. MY ACCOUNT - ALWAYS LAST */}
      <Tab.Screen
        name="Account"
        component={AccountScreen}
        options={{
          title: 'My Account',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="person-circle-outline"
              size={size}
              color={color}
            />
          ),
        }}
      />

    </Tab.Navigator>
  );
}

// ----------------------------------------------------
// STYLES
// ----------------------------------------------------

const styles = StyleSheet.create({

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F6FA',
    padding: 20,
  },

  loadingText: {
    marginTop: 12,
    color: '#123B2A',
    fontSize: 14,
  },

  errorTitle: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 10,
  },

  errorDescription: {
    fontSize: 14,
    color: '#888888',
    textAlign: 'center',
  },

  manageContainer: {
    flex: 1,
    backgroundColor: '#F5F6FA',
  },

  manageContent: {
    padding: 18,
    paddingBottom: 35,
  },

  manageHeading: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 15,
  },

  manageSubtitle: {
    fontSize: 14,
    color: '#777777',
    marginTop: 6,
    marginBottom: 25,
  },

  sectionHeading: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#123B2A',
    marginBottom: 12,
  },

  manageCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    padding: 15,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: {
      width: 0,
      height: 2,
    },
  },

  cardPressed: {
    opacity: 0.7,
  },

  manageIconContainer: {
    width: 45,
    height: 45,
    borderRadius: 12,
    backgroundColor: '#E8F2EC',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 13,
  },

  manageTextContainer: {
    flex: 1,
  },

  manageTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  manageDescription: {
    fontSize: 12,
    color: '#777777',
    marginTop: 4,
  },

});
